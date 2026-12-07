'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import {
  CameraIcon,
  CircleDotIcon,
  CrosshairIcon,
  InfoIcon,
  PlayIcon,
  RefreshIcon,
  ScanIcon,
  SparklesIcon,
  TargetIcon,
} from '@/components/Icons';
import { SectionHead, Segmented } from '@/components/ui';
import { BALL_COLOR_TYPES, detectBalls, type DetectedBall } from '@/lib/detect';
import { computeShot } from '@/lib/shots';
import { clamp, powerLabel } from '@/lib/utils';

interface NormPoint {
  x: number;
  y: number;
}

interface Points {
  cue: NormPoint | null;
  object: NormPoint | null;
  pocket: NormPoint | null;
}

interface NormDetection extends DetectedBall {
  x: number;
  y: number;
  r: number;
}

type ArStatus = 'idle' | 'starting' | 'live' | 'demo' | 'error';
type ArMode = 'aim' | 'detect';
type AimTool = 'cue' | 'object' | 'pocket';

const EMPTY_POINTS: Points = { cue: null, object: null, pocket: null };

export default function ArPage() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const workCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<AimTool | null>(null);

  const [status, setStatus] = useState<ArStatus>('idle');
  const [error, setError] = useState('');
  const [mode, setMode] = useState<ArMode>('aim');
  const [tool, setTool] = useState<AimTool>('cue');
  const [points, setPoints] = useState<Points>(EMPTY_POINTS);
  const [ballScale, setBallScale] = useState(0.042);
  const [detections, setDetections] = useState<NormDetection[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [lastScan, setLastScan] = useState<number | null>(null);

  const stateRef = useRef({ status, mode, points, ballScale, detections });
  useEffect(() => {
    stateRef.current = { status, mode, points, ballScale, detections };
  }, [status, mode, points, ballScale, detections]);

  const stopTracks = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const startCamera = useCallback(async () => {
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setError('Tu navegador no permite usar la cámara.');
      return;
    }
    if (!window.isSecureContext) {
      setStatus('error');
      setError('La cámara requiere HTTPS (o localhost). Abrí la app de forma segura.');
      return;
    }
    stopTracks();
    setStatus('starting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play().catch(() => undefined);
      }
      setStatus('live');
    } catch {
      setStatus('error');
      setError('No pudimos abrir la cámara. Revisá los permisos del navegador.');
    }
  }, [stopTracks]);

  const stopCamera = useCallback(() => {
    stopTracks();
    setDetections([]);
    setStatus('idle');
  }, [stopTracks]);

  const startDemo = useCallback(() => {
    stopTracks();
    setDetections([]);
    setError('');
    setStatus('demo');
  }, [stopTracks]);

  useEffect(() => () => stopTracks(), [stopTracks]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setSize({ w: rect.width, h: rect.height });
    });
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let running = true;

    const frame = () => {
      if (!running) return;
      const rect = canvas.getBoundingClientRect();
      const W = Math.max(1, Math.round(rect.width));
      const H = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
        canvas.width = Math.round(W * dpr);
        canvas.height = Math.round(H * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const s = stateRef.current;
      const video = videoRef.current;
      if (s.status === 'live' && video && video.readyState >= 2) {
        drawVideoCover(ctx, video, W, H);
      } else if (s.status === 'demo') {
        drawDemoTable(ctx, W, H);
      } else {
        drawIdleBackground(ctx, W, H);
      }

      if (s.mode === 'detect') {
        if (s.status === 'live') drawScanLine(ctx, W, H);
        drawDetections(ctx, s.detections, W, H);
      } else {
        drawAim(ctx, s.points, W, H, s.ballScale);
      }

      rafRef.current = requestAnimationFrame(frame);
    };

    rafRef.current = requestAnimationFrame(frame);
    return () => {
      running = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const analyzeFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) return;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const scale = Math.min(1, 380 / rect.width);
    const w = Math.max(80, Math.round(rect.width * scale));
    const h = Math.max(60, Math.round(rect.height * scale));

    let work = workCanvasRef.current;
    if (!work) {
      work = document.createElement('canvas');
      workCanvasRef.current = work;
    }
    work.width = w;
    work.height = h;
    const ctx = work.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    drawVideoCover(ctx, video, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    const minSide = Math.min(w, h);
    const balls = detectBalls(data, { maxBalls: 16 });
    setDetections(
      balls.map((ball) => ({
        ...ball,
        x: ball.x / w,
        y: ball.y / h,
        r: ball.r / minSide,
      })),
    );
    setLastScan(Date.now());
  }, []);

  useEffect(() => {
    if (mode !== 'detect' || status !== 'live') return;
    analyzeFrame();
    const timer = window.setInterval(analyzeFrame, 750);
    return () => window.clearInterval(timer);
  }, [mode, status, analyzeFrame]);

  useEffect(() => {
    if (mode !== 'detect') setDetections([]);
  }, [mode]);

  useEffect(() => {
    if (status !== 'live' && status !== 'demo') setDetections([]);
  }, [status]);

  const toPx = (p: NormPoint) => ({ x: p.x * size.w, y: p.y * size.h });

  const shot = useMemo(() => {
    if (!points.cue || !points.object || !points.pocket) return null;
    if (!size.w || !size.h) return null;
    return computeShot(
      toPx(points.cue),
      toPx(points.object),
      toPx(points.pocket),
      ballScale * Math.min(size.w, size.h),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [points, size.w, size.h, ballScale]);

  const pointFromEvent = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      point: {
        x: clamp((event.clientX - rect.left) / rect.width, 0, 1),
        y: clamp((event.clientY - rect.top) / rect.height, 0, 1),
      },
      rect,
    };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (mode !== 'aim') return;
    const hit = pointFromEvent(event);
    if (!hit) return;
    const { point, rect } = hit;
    const px = point.x * rect.width;
    const py = point.y * rect.height;
    const radius = Math.max(18, ballScale * Math.min(rect.width, rect.height) * 1.9);

    let nearest: AimTool | null = null;
    let best = radius;
    (['cue', 'object', 'pocket'] as AimTool[]).forEach((key) => {
      const existing = points[key];
      if (!existing) return;
      const distance = Math.hypot(
        existing.x * rect.width - px,
        existing.y * rect.height - py,
      );
      if (distance < best) {
        best = distance;
        nearest = key;
      }
    });

    const target: AimTool = nearest ?? tool;
    setTool(target);
    setPoints((prev) => ({ ...prev, [target]: point }));
    dragRef.current = target;
    canvasRef.current?.setPointerCapture?.(event.pointerId);

    if (!nearest) {
      if (target === 'cue') setTool('object');
      else if (target === 'object') setTool('pocket');
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const active = dragRef.current;
    if (!active || mode !== 'aim') return;
    const hit = pointFromEvent(event);
    if (!hit) return;
    setPoints((prev) => ({ ...prev, [active]: hit.point }));
  };

  const endDrag = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    dragRef.current = null;
    canvasRef.current?.releasePointerCapture?.(event.pointerId);
  };

  const resetPoints = () => {
    setPoints(EMPTY_POINTS);
    setTool('cue');
  };

  const statusInfo: Record<ArStatus, { label: string; tone: string }> = {
    idle: { label: 'Sin cámara', tone: 'chip--muted' },
    starting: { label: 'Encendiendo…', tone: 'chip--gold' },
    live: { label: 'Cámara activa', tone: 'chip--accent' },
    demo: { label: 'Modo demo', tone: 'chip--blue' },
    error: { label: 'Error de cámara', tone: 'chip--danger' },
  };

  const recommendation = !shot
    ? 'Marcá la bola blanca, la bola objeto y una boca para calcular el tiro.'
    : !shot.feasible
      ? 'Corte demasiado cerrado: buscá otra boca o jugá una defensa.'
      : shot.cutAngle < 20
        ? 'Tiro casi recto: apuntá al centro del punto fantasma y meté velocidad media.'
        : shot.cutAngle < 40
          ? 'Corte cómodo. Controlá la fuerza y seguí la línea hacia el punto fantasma.'
          : shot.cutAngle < 60
            ? 'Corte exigente: pegá fino, con efecto suave y potencia controlada.'
            : 'Corte muy cerrado: usá poco efecto, pegá muy fino y priorizá la precisión.';

  const difficulty = !shot
    ? null
    : !shot.feasible
      ? { label: 'Imposible', tone: 'chip--danger' }
      : shot.cutAngle < 20
        ? { label: 'Fácil', tone: 'chip--accent' }
        : shot.cutAngle < 40
          ? { label: 'Media', tone: 'chip--gold' }
          : shot.cutAngle < 60
            ? { label: 'Difícil', tone: 'chip--danger' }
            : { label: 'Muy difícil', tone: 'chip--danger' };

  const detectedSummary = useMemo(() => {
    const map = new Map<string, { label: string; hex: string; count: number }>();
    for (const ball of detections) {
      const current = map.get(ball.colorKey);
      if (current) current.count += 1;
      else map.set(ball.colorKey, { label: ball.label, hex: ball.hex, count: 1 });
    }
    return Array.from(map.values());
  }, [detections]);

  return (
    <div className="stack-lg">
      <header className="page-head">
        <div>
          <span className="eyebrow">
            <CameraIcon size={15} /> Realidad aumentada
          </span>
          <h1 className="page-title">Cámara AR</h1>
          <p className="page-sub">
            Detectá bolas y calculá el punto fantasma para apuntar mejor. Todo en tu dispositivo.
          </p>
        </div>
        <span className="chip chip--gold">Beta</span>
      </header>

      <div className="ar-layout">
        <section className="ar">
          <div className="ar__stage">
            <video ref={videoRef} className="ar__video" playsInline muted autoPlay aria-hidden="true" />
            <canvas
              ref={canvasRef}
              className="ar__canvas"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={endDrag}
              onPointerCancel={endDrag}
              aria-label="Vista de cámara con asistente de tiros"
            />

            <div className="ar__badge">
              <span className={`chip ${statusInfo[status].tone}`}>
                <span className={`dot ${status === 'live' ? 'dot--live' : ''}`} />
                {statusInfo[status].label}
              </span>
              {mode === 'detect' && status === 'live' ? (
                <span className="chip chip--muted">
                  <ScanIcon size={13} /> {detections.length} bolas
                </span>
              ) : null}
            </div>

            {status !== 'live' && status !== 'demo' ? (
              <div className="ar__start">
                <span className="ar__start-icon">
                  <CameraIcon size={34} />
                </span>
                <h2 className="ar__start-title">
                  {status === 'error' ? 'No pudimos abrir la cámara' : 'Encendé la cámara'}
                </h2>
                <p className="ar__start-text">
                  {status === 'error'
                    ? error
                    : 'Apuntá a la mesa desde arriba. También podés probar el asistente en modo demo.'}
                </p>
                <div className="row row--center row--wrap">
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={startCamera}
                    disabled={status === 'starting'}
                  >
                    <CameraIcon size={18} />
                    {status === 'starting' ? 'Encendiendo…' : 'Encender cámara'}
                  </button>
                  <button type="button" className="btn btn--ghost" onClick={startDemo}>
                    <PlayIcon size={18} /> Modo demo
                  </button>
                </div>
              </div>
            ) : null}

            <div className="ar__modebar">
              <Segmented<ArMode>
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'aim', label: 'Asistente', icon: <TargetIcon size={15} /> },
                  { value: 'detect', label: 'Detectar', icon: <ScanIcon size={15} /> },
                ]}
              />
            </div>

            {status === 'demo' ? (
              <div className="ar__demo-tag">
                <SparklesIcon size={14} /> Mesa de práctica · tocá para apuntar
              </div>
            ) : null}
          </div>

          <div className="ar__controls">
            {mode === 'aim' ? (
              <>
                <div className="ar__tools">
                  <button
                    type="button"
                    className={`tool ${tool === 'cue' ? 'is-active' : ''}`}
                    onClick={() => setTool('cue')}
                  >
                    <span className="tool__dot tool__dot--white" /> Bola blanca
                  </button>
                  <button
                    type="button"
                    className={`tool ${tool === 'object' ? 'is-active' : ''}`}
                    onClick={() => setTool('object')}
                  >
                    <span className="tool__dot tool__dot--object" /> Bola objeto
                  </button>
                  <button
                    type="button"
                    className={`tool ${tool === 'pocket' ? 'is-active' : ''}`}
                    onClick={() => setTool('pocket')}
                  >
                    <span className="tool__dot tool__dot--pocket" /> Boca
                  </button>
                  <button type="button" className="tool tool--ghost" onClick={resetPoints}>
                    <RefreshIcon size={16} /> Limpiar
                  </button>
                </div>

                <div className="ar__slider">
                  <label className="field__label" htmlFor="ball-scale">
                    Tamaño de bola en pantalla
                  </label>
                  <input
                    id="ball-scale"
                    type="range"
                    min={0.025}
                    max={0.07}
                    step={0.001}
                    value={ballScale}
                    onChange={(e) => setBallScale(Number(e.target.value))}
                  />
                  <span className="ar__slider-value">{Math.round(ballScale * 1000) / 10}%</span>
                </div>

                <div className="ar__hintline">
                  <InfoIcon size={16} />
                  <span>
                    Tocá o arrastrá sobre la mesa para ubicar y mover cada punto. Herramienta
                    activa:{' '}
                    <strong>
                      {tool === 'cue'
                        ? 'bola blanca'
                        : tool === 'object'
                          ? 'bola objeto'
                          : 'boca'}
                    </strong>
                    .
                  </span>
                </div>
              </>
            ) : (
              <div className="ar__detect-note">
                <ScanIcon size={18} />
                <span>
                  {status === 'live'
                    ? 'Análisis automático cada 0,75 s. La detección por color es orientativa; usá el asistente para precisión.'
                    : 'La detección automática necesita la cámara encendida. Podés practicar el asistente en modo demo.'}
                </span>
                <button
                  type="button"
                  className="btn btn--soft btn--sm"
                  onClick={analyzeFrame}
                  disabled={status !== 'live'}
                >
                  <RefreshIcon size={15} /> Analizar ahora
                </button>
              </div>
            )}
          </div>
        </section>

        <aside className="ar-side">
          {mode === 'aim' ? (
            <div className="card ar-card">
              <SectionHead
                title={
                  <span className="inline-icon">
                    <CrosshairIcon size={18} /> Asistente de tiro
                  </span>
                }
              />
              <ul className="checklist">
                <ChecklistItem done={!!points.cue} label="Bola blanca" />
                <ChecklistItem done={!!points.object} label="Bola objeto" />
                <ChecklistItem done={!!points.pocket} label="Boca" />
              </ul>

              {shot ? (
                <div className="shot-card">
                  <div className="shot-card__row">
                    <span className="shot-card__label">Ángulo de corte</span>
                    <span className="shot-card__value">{Math.round(shot.cutAngle)}°</span>
                  </div>
                  {difficulty ? (
                    <div className="shot-card__row">
                      <span className="shot-card__label">Dificultad</span>
                      <span className={`chip ${difficulty.tone}`}>{difficulty.label}</span>
                    </div>
                  ) : null}
                  <div className="shot-card__row">
                    <span className="shot-card__label">Potencia sugerida</span>
                    <span className="shot-card__value">
                      {shot.power}% · {powerLabel(shot.power)}
                    </span>
                  </div>
                  <div className="bar">
                    <span className="bar__fill" style={{ width: `${shot.power}%` }} />
                  </div>
                  <div className="shot-card__row">
                    <span className="shot-card__label">Distancias</span>
                    <span className="shot-card__value">
                      {Math.round(shot.cueDistance)}px → {Math.round(shot.objectDistance)}px
                    </span>
                  </div>
                </div>
              ) : null}

              <p className={`ar-tip ${shot && !shot.feasible ? 'ar-tip--warn' : ''}`}>
                <SparklesIcon size={16} /> {recommendation}
              </p>

              <p className="muted-note">
                Arrastrá cualquier punto para ajustarlo. La línea verde marca hacia dónde
                apuntar y la azul punteada, la salida de la bola blanca después del impacto.
              </p>
            </div>
          ) : (
            <div className="card ar-card">
              <SectionHead
                title={
                  <span className="inline-icon">
                    <ScanIcon size={18} /> Bolas detectadas
                  </span>
                }
              />
              {status !== 'live' ? (
                <p className="muted-note">
                  Encendé la cámara para activar la detección automática.
                </p>
              ) : detectedSummary.length ? (
                <>
                  <div className="detected-list">
                    {detectedSummary.map((item) => (
                      <span key={item.label} className="detected-item">
                        <span
                          className="detected-item__dot"
                          style={{ background: item.hex }}
                        />
                        {item.label}
                        <strong>{item.count}</strong>
                      </span>
                    ))}
                  </div>
                  <p className="muted-note">
                    {lastScan
                      ? `Último análisis: ${new Date(lastScan).toLocaleTimeString('es')}`
                      : 'Analizando…'}
                  </p>
                </>
              ) : (
                <p className="muted-note">
                  Sin detecciones todavía. Mejorá la luz, evitá sombras y mantené la mesa quieta.
                </p>
              )}

              <div className="palette">
                {BALL_COLOR_TYPES.map((type) => (
                  <span key={type.key} className="palette__item">
                    <span className="palette__dot" style={{ background: type.hex }} />
                    {type.label}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="card ar-card ar-card--help">
            <SectionHead title="Cómo usarlo" />
            <ol className="steps">
              <li>Apoyá el teléfono sobre la mesa o sostenelo firme desde arriba.</li>
              <li>En modo asistente, marcá bola blanca, bola objeto y la boca elegida.</li>
              <li>Usá el ángulo y la potencia sugerida como guía, no como verdad absoluta.</li>
              <li>La detección por color funciona mejor con luz pareja y sin reflejos.</li>
            </ol>
            <p className="muted-note">
              <InfoIcon size={14} /> Nada de lo que ve la cámara se sube a internet: el
              procesamiento es local.
            </p>
          </div>
        </aside>
      </div>

      <div className="ar__footer-actions">
        {status === 'live' || status === 'demo' ? (
          <button type="button" className="btn btn--ghost" onClick={stopCamera}>
            Detener {status === 'demo' ? 'demo' : 'cámara'}
          </button>
        ) : null}
        {(status === 'demo' || status === 'live') && (
          <button type="button" className="btn btn--soft" onClick={startDemo}>
            <PlayIcon size={16} /> Reiniciar demo
          </button>
        )}
      </div>
    </div>
  );
}

function ChecklistItem({ done, label }: { done: boolean; label: string }) {
  return (
    <li className={done ? 'is-done' : ''}>
      <span className="checklist__mark">
        {done ? <CircleDotIcon size={16} /> : <span className="checklist__empty" />}
      </span>
      {label}
    </li>
  );
}

/* ------------------------------- Canvas utils ------------------------------ */

function drawVideoCover(
  ctx: CanvasRenderingContext2D,
  video: HTMLVideoElement,
  W: number,
  H: number,
) {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  if (!vw || !vh) return;
  const scale = Math.max(W / vw, H / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  const dx = (W - dw) / 2;
  const dy = (H - dh) / 2;
  ctx.drawImage(video, dx, dy, dw, dh);
}

function drawIdleBackground(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const gradient = ctx.createLinearGradient(0, 0, W, H);
  gradient.addColorStop(0, '#07130e');
  gradient.addColorStop(1, '#0b2a1e');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(46, 230, 166, 0.08)';
  ctx.lineWidth = 1;
  const step = Math.max(28, Math.round(Math.min(W, H) / 12));
  for (let x = step; x < W; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = step; y < H; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }
}

function drawDemoTable(ctx: CanvasRenderingContext2D, W: number, H: number) {
  ctx.fillStyle = '#06110d';
  ctx.fillRect(0, 0, W, H);
  const padX = W * 0.05;
  const padY = H * 0.1;
  const tx = padX;
  const ty = padY;
  const tw = W - padX * 2;
  const th = H - padY * 2;

  ctx.fillStyle = '#3a2416';
  roundedRect(ctx, tx - W * 0.02, ty - H * 0.03, tw + W * 0.04, th + H * 0.06, 18);
  ctx.fill();

  const felt = ctx.createRadialGradient(
    tx + tw * 0.4,
    ty + th * 0.35,
    10,
    tx + tw * 0.5,
    ty + th * 0.5,
    Math.max(tw, th),
  );
  felt.addColorStop(0, '#147a50');
  felt.addColorStop(1, '#0a3f2a');
  ctx.fillStyle = felt;
  roundedRect(ctx, tx, ty, tw, th, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // boca central superior/inferior + esquinas
  const pockets: Array<[number, number]> = [
    [tx, ty],
    [tx + tw / 2, ty],
    [tx + tw, ty],
    [tx, ty + th],
    [tx + tw / 2, ty + th],
    [tx + tw, ty + th],
  ];
  const pr = Math.min(W, H) * 0.028;
  for (const [px, py] of pockets) {
    ctx.beginPath();
    ctx.fillStyle = '#040a07';
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,196,81,0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const ballRadius = Math.min(W, H) * 0.028;
  const demoBalls: Array<[number, number, string]> = [
    [0.32, 0.62, '#f8fafc'],
    [0.55, 0.46, '#f5c451'],
    [0.6, 0.66, '#3a3a3a'],
    [0.68, 0.36, '#ef4444'],
    [0.44, 0.72, '#3b82f6'],
  ];
  for (const [nx, ny, color] of demoBalls) {
    const bx = nx * W;
    const by = ny * H;
    ctx.beginPath();
    ctx.fillStyle = color;
    ctx.arc(bx, by, ballRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.arc(bx - ballRadius * 0.3, by - ballRadius * 0.35, ballRadius * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = 'rgba(233,247,239,0.65)';
  ctx.font = '600 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('MODO DEMO · MESA DE PRÁCTICA', W / 2, H - H * 0.03);
}

function drawScanLine(ctx: CanvasRenderingContext2D, W: number, H: number) {
  const t = (performance.now() % 2600) / 2600;
  const y = t * H;
  const gradient = ctx.createLinearGradient(0, y - 26, 0, y + 4);
  gradient.addColorStop(0, 'rgba(46,230,166,0)');
  gradient.addColorStop(1, 'rgba(46,230,166,0.28)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, y - 26, W, 30);
  ctx.strokeStyle = 'rgba(46,230,166,0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.lineTo(W, y);
  ctx.stroke();
}

function drawLabel(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  maxWidth: number,
) {
  ctx.font = '600 11px system-ui, sans-serif';
  const width = ctx.measureText(text).width + 14;
  const height = 20;
  const bx = clamp(x - width / 2, 4, Math.max(4, maxWidth - width - 4));
  const by = Math.max(4, y - height - 8);
  ctx.fillStyle = 'rgba(6,17,13,0.82)';
  roundedRect(ctx, bx, by, width, height, 7);
  ctx.fill();
  ctx.strokeStyle = `${color}88`;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + width / 2, by + height / 2 + 0.5);
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
  stroke: string,
) {
  ctx.beginPath();
  ctx.fillStyle = fill;
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2;
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

function drawAim(
  ctx: CanvasRenderingContext2D,
  points: Points,
  W: number,
  H: number,
  ballScale: number,
) {
  const ballRadius = Math.max(8, ballScale * Math.min(W, H));
  const cue = points.cue ? { x: points.cue.x * W, y: points.cue.y * H } : null;
  const object = points.object ? { x: points.object.x * W, y: points.object.y * H } : null;
  const pocket = points.pocket ? { x: points.pocket.x * W, y: points.pocket.y * H } : null;

  if (cue && object && pocket) {
    const shot = computeShot(cue, object, pocket, ballRadius);
    if (shot) {
      const feasibleColor = shot.feasible ? '#2ee6a6' : '#ff6b6b';

      // línea objeto -> boca
      ctx.save();
      ctx.setLineDash([7, 6]);
      ctx.strokeStyle = 'rgba(245,196,81,0.9)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(object.x, object.y);
      ctx.lineTo(pocket.x, pocket.y);
      ctx.stroke();
      ctx.restore();

      // línea blanca -> punto fantasma
      ctx.save();
      ctx.setLineDash([9, 6]);
      ctx.strokeStyle = feasibleColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(cue.x, cue.y);
      ctx.lineTo(shot.ghost.x, shot.ghost.y);
      ctx.stroke();
      ctx.restore();

      // punto fantasma
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = 'rgba(233,247,239,0.85)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(shot.ghost.x, shot.ghost.y, ballRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // punto de contacto
      drawDot(ctx, shot.contact.x, shot.contact.y, 3.5, '#ffffff', 'rgba(0,0,0,0.4)');

      // tangente de salida de la bola blanca
      const dot = shot.aimDir.x * shot.objectDir.x + shot.aimDir.y * shot.objectDir.y;
      let tx = shot.aimDir.x - shot.objectDir.x * dot;
      let ty = shot.aimDir.y - shot.objectDir.y * dot;
      const tangentLen = Math.hypot(tx, ty);
      if (tangentLen > 0.02) {
        tx /= tangentLen;
        ty /= tangentLen;
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = 'rgba(90,169,255,0.85)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(shot.contact.x, shot.contact.y);
        ctx.lineTo(
          shot.contact.x + tx * ballRadius * 4.2,
          shot.contact.y + ty * ballRadius * 4.2,
        );
        ctx.stroke();
        ctx.restore();
      }

      // flecha de dirección
      const arrowLen = ballRadius * 2.6;
      const ax = object.x + shot.objectDir.x * arrowLen;
      const ay = object.y + shot.objectDir.y * arrowLen;
      ctx.strokeStyle = 'rgba(245,196,81,0.95)';
      ctx.fillStyle = 'rgba(245,196,81,0.95)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(object.x, object.y);
      ctx.lineTo(ax, ay);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(
        ax - shot.objectDir.x * 9 - shot.objectDir.y * 5,
        ay - shot.objectDir.y * 9 + shot.objectDir.x * 5,
      );
      ctx.lineTo(
        ax - shot.objectDir.x * 9 + shot.objectDir.y * 5,
        ay - shot.objectDir.y * 9 - shot.objectDir.x * 5,
      );
      ctx.closePath();
      ctx.fill();

      drawLabel(
        ctx,
        `${Math.round(shot.cutAngle)}°`,
        shot.ghost.x,
        shot.ghost.y,
        feasibleColor,
        W,
      );
    }
  }

  if (object) drawDot(ctx, object.x, object.y, ballRadius, '#5aa9ff', '#dbeafe');
  if (cue) drawDot(ctx, cue.x, cue.y, ballRadius, '#f8fafc', '#94a3b8');
  if (pocket) {
    drawDot(ctx, pocket.x, pocket.y, ballRadius * 0.85, 'rgba(4,10,7,0.92)', '#f5c451');
    drawLabel(ctx, 'Boca', pocket.x, pocket.y, '#f5c451', W);
  }
  if (cue) drawLabel(ctx, 'Blanca', cue.x, cue.y, '#f8fafc', W);
  if (object) drawLabel(ctx, 'Objeto', object.x, object.y, '#5aa9ff', W);
}

function drawDetections(
  ctx: CanvasRenderingContext2D,
  detections: NormDetection[],
  W: number,
  H: number,
) {
  const minSide = Math.min(W, H);
  detections.forEach((ball, index) => {
    const x = ball.x * W;
    const y = ball.y * H;
    const r = Math.max(6, ball.r * minSide);
    ctx.save();
    ctx.strokeStyle = ball.hex;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = `${ball.hex}22`;
    ctx.fill();
    ctx.restore();
    if (index < 10) drawLabel(ctx, ball.label, x, y - r, ball.hex, W);
  });
}
