import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  Loader2,
  Music,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { PromoAudioEngine, VoiceoverSegmentData } from '../video/audioEngine';
import {
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  renderPromoFrame,
} from '../video/canvasRenderer';
import {
  ContactDetails,
  DEFAULT_CONTACT_DETAILS,
  SCENES,
  SceneId,
  TOTAL_DURATION,
  formatTimecode,
  getSceneAtTime,
  mapMasterTimeToClipTime,
} from '../video/timeline';

type VoiceoverStatus = 'idle' | 'loading' | 'ready' | 'error';

export default function VideoStudio() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioEngineRef = useRef<PromoAudioEngine | null>(null);

  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [voStatus, setVoStatus] = useState<VoiceoverStatus>('idle');
  const [voError, setVoError] = useState<string>('');
  const [voSegments, setVoSegments] = useState<VoiceoverSegmentData[]>([]);
  const [bgmMuted, setBgmMuted] = useState<boolean>(false);
  const [voMuted, setVoMuted] = useState<boolean>(false);
  const [contact, setContact] = useState<ContactDetails>(DEFAULT_CONTACT_DETAILS);

  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [exportStatusText, setExportStatusText] = useState<string>('');
  const [exportError, setExportError] = useState<string>('');
  const exportAbortRef = useRef<boolean>(false);

  const timeRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const contactRef = useRef<ContactDetails>(contact);

  useEffect(() => {
    contactRef.current = contact;
  }, [contact]);

  // Initialize Web Audio Engine once
  useEffect(() => {
    const engine = new PromoAudioEngine();
    audioEngineRef.current = engine;
    return () => {
      engine.dispose();
      audioEngineRef.current = null;
    };
  }, []);

  // Load / generate Bangla Voiceover automatically on mount
  const fetchVoiceover = useCallback(async () => {
    setVoStatus('loading');
    setVoError('');
    try {
      const res = await fetch('/api/tts/voiceover', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Voiceover generation failed');
      }
      const segments = (data.segments || []) as VoiceoverSegmentData[];
      setVoSegments(segments);
      if (audioEngineRef.current) {
        await audioEngineRef.current.loadVoiceoverSegments(segments);
      }
      setVoStatus('ready');
    } catch (err: unknown) {
      setVoStatus('error');
      setVoError(
        err instanceof Error ? err.message : 'Unable to load Bangla voiceover',
      );
    }
  }, []);

  useEffect(() => {
    fetchVoiceover();
  }, [fetchVoiceover]);

  // Keep mute states synced with audio engine
  useEffect(() => {
    audioEngineRef.current?.setMuted({ bgmMuted, voMuted });
  }, [bgmMuted, voMuted]);

  const syncVideoElementToMasterTime = useCallback(
    (t: number, playing: boolean) => {
      const videoEl = videoRef.current;
      if (!videoEl) return;

      const mapping = mapMasterTimeToClipTime(t);
      if (!mapping.isActive) {
        if (!videoEl.paused) videoEl.pause();
        // Pre-cue first frame during Scene 2 so transition into Scene 3 is instant
        if (t >= 8.7 && t < 11.15 && Math.abs(videoEl.currentTime) > 0.08) {
          videoEl.currentTime = 0;
        }
        return;
      }

      if (playing && t >= 11.15) {
        const drift = Math.abs(videoEl.currentTime - mapping.clipTime);
        if (drift > 0.22) {
          videoEl.currentTime = mapping.clipTime;
        }
        if (videoEl.paused) {
          videoEl.play().catch(() => {});
        }
      } else {
        if (!videoEl.paused) videoEl.pause();
        if (Math.abs(videoEl.currentTime - mapping.clipTime) > 0.04) {
          videoEl.currentTime = mapping.clipTime;
        }
      }
    },
    [],
  );

  // Draw current frame helper
  const drawCurrentCanvasFrame = useCallback((t: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    renderPromoFrame({
      ctx,
      width: canvas.width,
      height: canvas.height,
      time: t,
      videoEl: videoRef.current,
      contact: contactRef.current,
    });
  }, []);

  // Re-render when contact details or time change while paused
  useEffect(() => {
    if (!isPlaying) {
      drawCurrentCanvasFrame(currentTime);
    }
  }, [contact, currentTime, isPlaying, drawCurrentCanvasFrame]);

  // Animation loop when playing
  useEffect(() => {
    isPlayingRef.current = isPlaying;
    if (!isPlaying) {
      audioEngineRef.current?.stop();
      syncVideoElementToMasterTime(timeRef.current, false);
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();

    const startAudio = async () => {
      if (audioEngineRef.current) {
        await audioEngineRef.current.startAt(timeRef.current);
      }
    };
    startAudio();

    const tick = (now: number) => {
      if (!isPlayingRef.current) return;
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      let nextTime = timeRef.current + dt;
      if (nextTime >= TOTAL_DURATION) {
        nextTime = TOTAL_DURATION;
        timeRef.current = nextTime;
        setCurrentTime(nextTime);
        syncVideoElementToMasterTime(nextTime, false);
        drawCurrentCanvasFrame(nextTime);
        setIsPlaying(false);
        return;
      }

      timeRef.current = nextTime;
      setCurrentTime(nextTime);
      syncVideoElementToMasterTime(nextTime, true);
      drawCurrentCanvasFrame(nextTime);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [isPlaying, drawCurrentCanvasFrame, syncVideoElementToMasterTime]);

  // Redraw when Scene 3 reference video finishes loading or seeking
  useEffect(() => {
    const videoEl = videoRef.current;
    if (!videoEl) return;
    const onFrameReady = () => {
      if (!isPlayingRef.current) {
        drawCurrentCanvasFrame(timeRef.current);
      }
    };
    videoEl.addEventListener('loadeddata', onFrameReady);
    videoEl.addEventListener('seeked', onFrameReady);
    return () => {
      videoEl.removeEventListener('loadeddata', onFrameReady);
      videoEl.removeEventListener('seeked', onFrameReady);
    };
  }, [drawCurrentCanvasFrame]);

  const seekTo = useCallback(
    (targetSeconds: number) => {
      const clamped = Math.max(0, Math.min(TOTAL_DURATION, targetSeconds));
      timeRef.current = clamped;
      setCurrentTime(clamped);
      syncVideoElementToMasterTime(clamped, isPlayingRef.current);
      if (isPlayingRef.current) {
        audioEngineRef.current?.startAt(clamped);
      }
      drawCurrentCanvasFrame(clamped);
    },
    [drawCurrentCanvasFrame, syncVideoElementToMasterTime],
  );

  const togglePlay = useCallback(() => {
    if (isExporting) return;
    if (timeRef.current >= TOTAL_DURATION - 0.05) {
      timeRef.current = 0;
      setCurrentTime(0);
    }
    setIsPlaying((prev) => !prev);
  }, [isExporting]);

  const handleRestart = useCallback(() => {
    if (isExporting) return;
    timeRef.current = 0;
    setCurrentTime(0);
    syncVideoElementToMasterTime(0, true);
    setIsPlaying(true);
  }, [isExporting, syncVideoElementToMasterTime]);

  const jumpToScene = useCallback(
    (sceneId: SceneId) => {
      if (isExporting) return;
      const target = SCENES.find((s) => s.id === sceneId);
      if (!target) return;
      // If jumping to Scene 3, seek slightly past start if user wants immediate clip preview
      const jumpTime = target.start === 11 ? 11.2 : target.start + 0.2;
      seekTo(jumpTime);
    },
    [isExporting, seekTo],
  );

  // Full 1080x1920 MP4 Export using real-time Canvas + AudioEngine -> ffmpeg server transcode
  const handleExportMp4 = useCallback(async () => {
    if (isExporting) return;
    setIsPlaying(false);
    setExportError('');
    setIsExporting(true);
    setExportProgress(0);
    setExportStatusText('Preparing 1080x1920 render...');
    exportAbortRef.current = false;

    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = LOGICAL_WIDTH;
    exportCanvas.height = LOGICAL_HEIGHT;
    const exportCtx = exportCanvas.getContext('2d');
    if (!exportCtx) {
      setIsExporting(false);
      setExportError('Canvas context unavailable');
      return;
    }

    try {
      const videoStream = exportCanvas.captureStream(30);
      const audioStream = audioEngineRef.current?.getExportAudioStream();
      const combinedTracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];
      if (audioStream) {
        combinedTracks.push(...audioStream.getAudioTracks());
      }
      const combinedStream = new MediaStream(combinedTracks);

      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : 'video/webm';

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 6_000_000,
      });

      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };

      const recordingDone = new Promise<Blob>((resolve) => {
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType }));
        };
      });

      // Reset clip and start audio at 0:00
      timeRef.current = 0;
      setCurrentTime(0);
      syncVideoElementToMasterTime(0, false);
      if (audioEngineRef.current) {
        await audioEngineRef.current.startAt(0);
      }

      recorder.start(250);
      setExportStatusText('Recording 40s promo with Bangla audio...');

      const startPerf = performance.now();

      await new Promise<void>((resolve) => {
        const renderLoop = (now: number) => {
          if (exportAbortRef.current) {
            resolve();
            return;
          }
          const elapsed = (now - startPerf) / 1000;
          const clamped = Math.min(TOTAL_DURATION, elapsed);
          timeRef.current = clamped;
          setCurrentTime(clamped);
          setExportProgress(Math.round((clamped / TOTAL_DURATION) * 85));

          syncVideoElementToMasterTime(clamped, true);

          renderPromoFrame({
            ctx: exportCtx,
            width: LOGICAL_WIDTH,
            height: LOGICAL_HEIGHT,
            time: clamped,
            videoEl: videoRef.current,
            contact: contactRef.current,
          });
          drawCurrentCanvasFrame(clamped);

          if (elapsed >= TOTAL_DURATION) {
            resolve();
            return;
          }
          requestAnimationFrame(renderLoop);
        };
        requestAnimationFrame(renderLoop);
      });

      audioEngineRef.current?.stop();
      syncVideoElementToMasterTime(TOTAL_DURATION, false);

      if (exportAbortRef.current) {
        recorder.stop();
        setIsExporting(false);
        return;
      }

      recorder.stop();
      const webmBlob = await recordingDone;

      setExportProgress(90);
      setExportStatusText('Encoding MP4 file...');

      const res = await fetch('/api/export/mp4', {
        method: 'POST',
        headers: { 'Content-Type': 'video/webm' },
        body: webmBlob,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Server MP4 conversion failed');
      }

      const mp4Blob = await res.blob();
      const url = URL.createObjectURL(mp4Blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'avado-tech-promo-bn.mp4';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setExportProgress(100);
      setExportStatusText('MP4 downloaded');
      setTimeout(() => {
        setIsExporting(false);
        setExportStatusText('');
      }, 1500);
    } catch (err: unknown) {
      audioEngineRef.current?.stop();
      setIsExporting(false);
      setExportError(err instanceof Error ? err.message : 'Export failed');
    }
  }, [drawCurrentCanvasFrame, isExporting, syncVideoElementToMasterTime]);

  const cancelExport = useCallback(() => {
    exportAbortRef.current = true;
    audioEngineRef.current?.stop();
    setIsExporting(false);
    setExportStatusText('');
  }, []);

  const activeSceneState = useMemo(
    () => getSceneAtTime(currentTime),
    [currentTime],
  );

  const activeVoSegment = voSegments.find(
    (seg) => seg.sceneId === activeSceneState.scene.id,
  );

  return (
    <div
      className="min-h-screen bg-[#F6F8F7] text-[#0D1F18] flex flex-col"
      data-scene={activeSceneState.scene.id}
      data-playing={isPlaying ? 'true' : 'false'}
    >
      {/* Hidden preloaded Scene 3 reference clip (H.264 retimed exact 0:03-0:27) */}
      <video
        ref={videoRef}
        src="/assets/scene3_clip.mp4"
        muted
        playsInline
        preload="auto"
        className="hidden"
      />

      {/* Top Bar: strict 3-zone contract */}
      <header className="border-b border-[#DCE5E0] bg-white">
        <div className="max-w-[1200px] mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-[#0B4A35] whitespace-nowrap shrink-0"
          >
            Avado Tech
          </a>

          <nav
            aria-label="Scene navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#475E54]"
          >
            {SCENES.map((scene) => {
              const isCurrent = activeSceneState.scene.id === scene.id;
              return (
                <button
                  key={scene.id}
                  type="button"
                  onClick={() => jumpToScene(scene.id)}
                  className={`whitespace-nowrap shrink-0 transition-colors pb-0.5 cursor-pointer ${
                    isCurrent
                      ? 'text-[#0B4A35] font-semibold border-b-2 border-[#0B4A35]'
                      : 'hover:text-[#0B4A35]'
                  }`}
                >
                  Scene {scene.id}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleExportMp4}
              disabled={isExporting}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#0B4A35] rounded-lg hover:bg-[#083A29] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isExporting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>{isExporting ? `Exporting ${exportProgress}%` : 'Export MP4'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-6 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left/Center: 9:16 Vertical Promotional Video Stage */}
        <section
          aria-label="9:16 promotional video stage"
          className="lg:col-span-5 flex flex-col items-center"
        >
          <div className="w-full max-w-[332px] flex flex-col gap-3">
            <div className="flex items-baseline justify-between gap-2">
              <h1 className="text-lg font-bold tracking-tight text-[#0D1F18] whitespace-nowrap">
                Promo Preview
              </h1>
              <p className="text-xs text-[#4E665B] font-mono-tabular whitespace-nowrap">
                9:16 · 40s · Bangla
              </p>
            </div>

            {/* 9:16 Canvas Frame */}
            <div className="relative w-full aspect-[9/16] rounded-2xl overflow-hidden bg-[#063223] shadow-lg border border-[#D4E0DA]">
              <canvas
                ref={canvasRef}
                width={540}
                height={960}
                data-testid="promo-canvas"
                className="w-full h-full block"
              />

              {/* Subtle center play overlay when paused at 0:00 */}
              {!isPlaying && !isExporting && currentTime === 0 && (
                <button
                  type="button"
                  onClick={togglePlay}
                  aria-label="Play promotional video"
                  className="absolute inset-0 flex items-center justify-center bg-black/15 hover:bg-black/25 transition-colors cursor-pointer group"
                >
                  <span className="w-16 h-16 rounded-full bg-[#F5C542] text-[#063223] flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
                    <Play className="w-7 h-7 fill-current ml-0.5" />
                  </span>
                </button>
              )}
            </div>

            {/* Playback & Scrubber Bar */}
            <div className="bg-white border border-[#DCE5E0] rounded-xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={togglePlay}
                    disabled={isExporting}
                    aria-label={isPlaying ? 'Pause video' : 'Play video'}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0B4A35] text-white text-sm font-semibold hover:bg-[#083A29] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="w-4 h-4" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        <span>Play</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleRestart}
                    disabled={isExporting}
                    aria-label="Restart video"
                    className="p-2 rounded-lg border border-[#DCE5E0] text-[#354B41] hover:bg-[#F1F6F3] disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>

                <span
                  data-testid="timecode"
                  className="text-sm font-mono-tabular font-medium text-[#0D1F18]"
                >
                  {formatTimecode(currentTime)} / {formatTimecode(TOTAL_DURATION)}
                </span>
              </div>

              {/* Timeline Range Input */}
              <div className="flex flex-col gap-1.5">
                <label htmlFor="timeline-scrubber" className="sr-only">
                  Video timeline scrubber
                </label>
                <input
                  id="timeline-scrubber"
                  type="range"
                  min={0}
                  max={TOTAL_DURATION}
                  step={0.05}
                  value={currentTime}
                  disabled={isExporting}
                  onChange={(e) => seekTo(Number(e.target.value))}
                  className="w-full accent-[#0B4A35] cursor-pointer"
                />

                {/* Scene Quick Markers */}
                <div className="grid grid-cols-5 gap-1.5 pt-1">
                  {SCENES.map((scene) => {
                    const active = activeSceneState.scene.id === scene.id;
                    return (
                      <button
                        key={scene.id}
                        type="button"
                        onClick={() => jumpToScene(scene.id)}
                        disabled={isExporting}
                        className={`px-1.5 py-1.5 rounded-md text-xs font-medium font-mono-tabular transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#0B4A35] text-white'
                            : 'bg-[#F1F5F3] text-[#3B5247] hover:bg-[#E4ECE8]'
                        }`}
                      >
                        S{scene.id} {scene.start}s
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Voiceover Script, Audio Mix, & Scene 5 Contact Customization */}
        <section
          aria-label="Production controls and script"
          className="lg:col-span-7 flex flex-col gap-5"
        >
          {/* Export Progress Banner (only when exporting or error) */}
          {(isExporting || exportError) && (
            <div className="bg-white border border-[#DCE5E0] rounded-xl p-4 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-4">
                <span className="text-sm font-semibold text-[#0D1F18]">
                  {exportError ? 'Export Error' : exportStatusText}
                </span>
                {isExporting && (
                  <button
                    type="button"
                    onClick={cancelExport}
                    className="text-xs font-medium text-[#7F1D1D] hover:underline cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
              </div>
              {isExporting && (
                <div className="w-full h-2 bg-[#E6EFEA] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#0B4A35] transition-all duration-150"
                    style={{ width: `${exportProgress}%` }}
                  />
                </div>
              )}
              {exportError && (
                <p className="text-xs text-[#991B1B]">{exportError}</p>
              )}
            </div>
          )}

          {/* Audio & Single-Voice Bangla Narration Card */}
          <div className="bg-white border border-[#DCE5E0] rounded-xl p-6 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-[#0D1F18]">
                  Bangla Voiceover & Audio Mix
                </h2>
                <p className="text-xs text-[#546B60] mt-0.5">
                  Single Bangla narrator · Soft upbeat music ducked under speech
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setVoMuted((v) => !v)}
                  aria-label={voMuted ? 'Unmute voiceover' : 'Mute voiceover'}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    voMuted
                      ? 'bg-[#F8FAF9] text-[#64748B] border-[#DCE5E0]'
                      : 'bg-[#ECFDF5] text-[#0B4A35] border-[#A7F3D0]'
                  }`}
                >
                  {voMuted ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  <span>Voice</span>
                </button>

                <button
                  type="button"
                  onClick={() => setBgmMuted((m) => !m)}
                  aria-label={bgmMuted ? 'Unmute background music' : 'Mute background music'}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    bgmMuted
                      ? 'bg-[#F8FAF9] text-[#64748B] border-[#DCE5E0]'
                      : 'bg-[#FEF9C3] text-[#854D0E] border-[#FDE047]'
                  }`}
                >
                  <Music className="w-3.5 h-3.5" />
                  <span>Music</span>
                </button>
              </div>
            </div>

            {voStatus === 'loading' && (
              <div className="flex items-center gap-2 text-sm text-[#4E665B] py-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#0B4A35]" />
                <span>Synthesizing single Bangla voiceover across 5 scenes...</span>
              </div>
            )}

            {voStatus === 'error' && (
              <div className="flex items-center justify-between gap-4 bg-[#FEF2F2] border border-[#FECACA] rounded-lg p-3">
                <p className="text-xs text-[#991B1B]">{voError}</p>
                <button
                  type="button"
                  onClick={fetchVoiceover}
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#991B1B] rounded-md shrink-0 cursor-pointer"
                >
                  Retry
                </button>
              </div>
            )}

            {voStatus === 'ready' && (
              <p className="text-xs text-[#0B4A35] font-medium">
                Voiceover ready · Puck (Single Voice){' '}
                {activeVoSegment
                  ? `· Scene ${activeVoSegment.sceneId} audio ${activeVoSegment.durationSec.toFixed(1)}s`
                  : ''}
              </p>
            )}

            {/* Scene Cue List with Bangla Script */}
            <div className="divide-y divide-[#E9EFEC] border-t border-[#E9EFEC] pt-1">
              {SCENES.map((scene) => {
                const isActive = activeSceneState.scene.id === scene.id;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => jumpToScene(scene.id)}
                    className={`w-full text-left py-3 px-3 rounded-lg transition-colors cursor-pointer ${
                      isActive ? 'bg-[#F0F7F4]' : 'hover:bg-[#F8FAF9]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1">
                      <span
                        className={`font-semibold ${
                          isActive ? 'text-[#0B4A35]' : 'text-[#3B5247]'
                        }`}
                      >
                        {String(scene.id).padStart(2, '0')}. {scene.name}
                      </span>
                      <span className="font-mono-tabular text-[#64796F]">
                        {formatTimecode(scene.start)}–{formatTimecode(scene.end)}
                      </span>
                    </div>
                    <p className="font-bangla text-sm text-[#1F352C] leading-relaxed">
                      {scene.voText}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Scene 5 Contact Details Customizer */}
          <div className="bg-white border border-[#DCE5E0] rounded-xl p-6 flex flex-col gap-4">
            <div className="flex items-baseline justify-between gap-4">
              <h2 className="text-base font-bold text-[#0D1F18]">
                Scene 5 Contact Details
              </h2>
              <button
                type="button"
                onClick={() => jumpToScene(5)}
                className="text-xs font-semibold text-[#0B4A35] hover:underline cursor-pointer"
              >
                Preview End Card
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="contact-website"
                  className="text-xs font-semibold text-[#3B5247]"
                >
                  Website
                </label>
                <input
                  id="contact-website"
                  type="text"
                  value={contact.website}
                  onChange={(e) =>
                    setContact((prev) => ({ ...prev, website: e.target.value }))
                  }
                  placeholder="avadotech.com"
                  className="px-3 py-2 text-sm border border-[#CBD8D1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B4A35]"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="contact-phone"
                  className="text-xs font-semibold text-[#3B5247]"
                >
                  Phone / WhatsApp
                </label>
                <input
                  id="contact-phone"
                  type="text"
                  value={contact.phone}
                  onChange={(e) =>
                    setContact((prev) => ({ ...prev, phone: e.target.value }))
                  }
                  placeholder="+880 1XXX-XXXXXX"
                  className="px-3 py-2 text-sm border border-[#CBD8D1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B4A35]"
                />
              </div>

              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <label
                  htmlFor="contact-email"
                  className="text-xs font-semibold text-[#3B5247]"
                >
                  Email
                </label>
                <input
                  id="contact-email"
                  type="email"
                  value={contact.email}
                  onChange={(e) =>
                    setContact((prev) => ({ ...prev, email: e.target.value }))
                  }
                  placeholder="hello@avadotech.com"
                  className="px-3 py-2 text-sm border border-[#CBD8D1] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0B4A35]"
                />
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
