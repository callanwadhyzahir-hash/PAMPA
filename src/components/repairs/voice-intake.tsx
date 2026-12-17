'use client';

import { useEffect, useRef, useState } from 'react';
import { LoaderCircle, Mic, Square, X } from 'lucide-react';

import { Notice, errorMessage } from '@/components/apple/fields';
import { Button } from '@/components/ui/button';
import { repairsService, type RepairVoiceFields } from '@/services/apple/apple.service';

const MAX_SECONDS = 120;
/** Enough for speech and keeps two minutes under half a megabyte. */
const AUDIO_BITS_PER_SECOND = 32_000;
/** Chrome/Android record WebM; Safari (iPhone/iPad) records MP4. */
const MIME_TYPES = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];

type Phase = 'idle' | 'starting' | 'recording' | 'processing';

function microphoneError(reason: unknown): string {
  const name = reason instanceof DOMException ? reason.name : '';
  if (name === 'NotAllowedError') return 'El navegador no tiene permiso para usar el micrófono. Habilitalo desde el candado de la barra de direcciones.';
  if (name === 'NotFoundError') return 'No se encontró ningún micrófono conectado.';
  return 'No se pudo usar el micrófono. Fijate que no lo esté usando otro programa.';
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/**
 * Records a dictation and hands back the fields it mentions. The order is
 * never created here: the clerk checks the form and confirms.
 */
export function VoiceIntake({
  missing,
  onFields,
  onBusyChange,
}: {
  /** What the form still needs, shown after the first dictation. */
  missing: string[];
  onFields: (fields: RepairVoiceFields) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [phase, setPhase] = useState<Phase>('idle');
  const [seconds, setSeconds] = useState(0);
  const [transcript, setTranscript] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<number | undefined>(undefined);
  const discardRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      // Leaving the page turns the microphone off and drops the recording.
      mountedRef.current = false;
      discardRef.current = true;
      window.clearInterval(timerRef.current);
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    };
  }, []);

  function change(next: Phase) {
    setPhase(next);
    onBusyChange(next !== 'idle');
  }

  async function send(audio: Blob, duration: number) {
    change('processing');
    try {
      const result = await repairsService.voiceIntake(audio, duration);
      if (!mountedRef.current) return;
      setTranscript(result.transcript);
      onFields(result.fields);
    } catch (reason) {
      if (mountedRef.current) setError(errorMessage(reason));
    } finally {
      if (mountedRef.current) change('idle');
    }
  }

  async function start() {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setError('Este navegador no permite grabar audio. Probá con Chrome actualizado.');
      return;
    }
    change('starting');
    let stream: MediaStream | null = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const active = stream;
      const release = () => active.getTracks().forEach((track) => track.stop());
      if (!mountedRef.current) return release();

      const mimeType = MIME_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(active, { mimeType, audioBitsPerSecond: AUDIO_BITS_PER_SECOND });
      const chunks: Blob[] = [];
      const startedAt = Date.now();
      discardRef.current = false;
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
      };
      recorder.onstop = () => {
        window.clearInterval(timerRef.current);
        release();
        recorderRef.current = null;
        if (!mountedRef.current) return;
        if (discardRef.current) return change('idle');
        const duration = (Date.now() - startedAt) / 1000;
        if (duration < 1 || !chunks.length) {
          setError('El audio quedó muy corto. Tocá el micrófono, hablá y después tocá "Listo".');
          return change('idle');
        }
        void send(new Blob(chunks, { type: recorder.mimeType || mimeType }), Math.min(duration, MAX_SECONDS));
      };
      recorder.start();
      recorderRef.current = recorder;
      setSeconds(0);
      change('recording');
      timerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        setSeconds(elapsed);
        if (elapsed >= MAX_SECONDS && recorder.state === 'recording') recorder.stop();
      }, 250);
    } catch (reason) {
      stream?.getTracks().forEach((track) => track.stop());
      if (!mountedRef.current) return;
      setError(microphoneError(reason));
      change('idle');
    }
  }

  function finish(discard: boolean) {
    discardRef.current = discard;
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
  }

  return (
    <section className="space-y-3 rounded-sm border border-primary/30 bg-primary/5 p-4" aria-label="Cargar hablando">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1 text-sm" aria-live="polite">
          {phase === 'recording' ? (
            <p className="flex items-center gap-2 font-medium">
              <span className="size-2.5 animate-pulse rounded-full bg-destructive" aria-hidden />
              Escuchando… <span className="font-mono tabular-nums" aria-hidden>{clock(seconds)}</span>
            </p>
          ) : phase === 'processing' ? (
            <p className="font-medium">Completando los datos…</p>
          ) : (
            <p className="font-medium">{transcript ? '¿Faltó algo? Grabá de nuevo y se agrega.' : 'Cargalo hablando'}</p>
          )}
          <p className="text-muted-foreground">
            Cliente, WhatsApp, equipo, qué le pasa, si enciende, clave, presupuesto y seña.
          </p>
        </div>
        {phase === 'recording' ? (
          <div className="flex gap-2">
            <Button type="button" variant="ghost" className="h-12" onClick={() => finish(true)}>
              <X className="size-4" /> Cancelar
            </Button>
            <Button type="button" variant="lime" className="h-12 flex-1 px-6 text-base" onClick={() => finish(false)}>
              <Square className="size-4 fill-current" /> Listo
            </Button>
          </div>
        ) : (
          <Button type="button" variant="lime" className="h-12 px-6 text-base" disabled={phase !== 'idle'} onClick={() => void start()}>
            {phase === 'idle' ? <Mic className="size-5" /> : <LoaderCircle className="size-5 animate-spin" />}
            {phase === 'processing' ? 'Un momento…' : 'Hablar'}
          </Button>
        )}
      </div>
      {!transcript && phase !== 'processing' ? (
        <p className="text-xs text-muted-foreground">
          Ejemplo: “Juan Pérez, 383 412 3456, Samsung A54, cambio de módulo, enciende, PIN 1234, presupuesto 45 mil, deja 10 mil de seña, para mañana”.
        </p>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}
      {transcript && phase === 'idle' ? (
        <div className="space-y-2 text-sm">
          <p className="text-muted-foreground">Se escuchó: “{transcript}”</p>
          {missing.length ? (
            <p className="font-medium text-warning">Falta: {missing.join(', ')}.</p>
          ) : (
            <p className="font-medium text-success">Está todo. Revisá el teléfono y la clave, y creá la orden.</p>
          )}
        </div>
      ) : null}
    </section>
  );
}
