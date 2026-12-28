import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  Mic,
  MicOff,
  PhoneOff,
  Sparkles,
  User,
  Video,
  Volume2,
  X,
} from 'lucide-react';

interface VideoInterviewModalProps {
  applicantName: string;
  applicantPhotoURL?: string;
  applicantTrade?: string;
  gigTitle?: string;
  onEndCall: () => void;
  onAccept?: () => void;
  onPlaySound?: () => void;
}

type DeviceQualityLevel = 'detecting' | 'hd' | 'sd' | 'low' | 'audio-only';

export function VideoInterviewModal({
  applicantName,
  applicantPhotoURL,
  applicantTrade,
  gigTitle,
  onEndCall,
  onAccept,
  onPlaySound,
}: VideoInterviewModalProps) {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [deviceQuality, setDeviceQuality] = useState<DeviceQualityLevel>('detecting');
  const [qualityLabel, setQualityLabel] = useState<string>('Detecting camera & mic...');
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [connected, setConnected] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [acceptedInsideCall, setAcceptedInsideCall] = useState(false);

  // Call timer
  useEffect(() => {
    const timer = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Simulated peer audio activity indicator
  useEffect(() => {
    const interval = setInterval(() => {
      setSpeaking(Math.random() > 0.45);
    }, 2400);
    return () => clearInterval(interval);
  }, []);

  // Camera acquisition with adaptive device quality detection
  useEffect(() => {
    let cancelled = false;

    const acquireMedia = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setDeviceQuality('audio-only');
        setQualityLabel('No camera support on device');
        setConnected(true);
        return;
      }

      // Try HD 720p first
      try {
        const hdStream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 1280 },
            height: { ideal: 720 },
            frameRate: { ideal: 30 },
          },
          audio: true,
        });

        if (cancelled) {
          hdStream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = hdStream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = hdStream;
        }

        const videoTrack = hdStream.getVideoTracks()[0];
        const settings = videoTrack?.getSettings?.() || {};
        const width = settings.width || 1280;

        if (width >= 1080) {
          setDeviceQuality('hd');
          setQualityLabel('Full HD (1080p) · High Quality');
        } else if (width >= 720) {
          setDeviceQuality('hd');
          setQualityLabel('HD Quality (720p) · Clear Video');
        } else {
          setDeviceQuality('sd');
          setQualityLabel('Standard Quality (480p) · Stable');
        }
        setConnected(true);
        return;
      } catch (hdErr) {
        // Fallback to standard definition
        try {
          const sdStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
            audio: true,
          });

          if (cancelled) {
            sdStream.getTracks().forEach((t) => t.stop());
            return;
          }

          streamRef.current = sdStream;
          if (localVideoRef.current) {
            localVideoRef.current.srcObject = sdStream;
          }
          setDeviceQuality('sd');
          setQualityLabel('Standard Definition · Optimized for bandwidth');
          setConnected(true);
          return;
        } catch (sdErr) {
          // Fallback to audio-only if video fails or permission was denied
          try {
            const audioStream = await navigator.mediaDevices.getUserMedia({
              video: false,
              audio: true,
            });
            if (cancelled) {
              audioStream.getTracks().forEach((t) => t.stop());
              return;
            }
            streamRef.current = audioStream;
            setDeviceQuality('audio-only');
            setQualityLabel('Audio Interview · Camera unavailable');
            setCameraOff(true);
            setConnected(true);
          } catch {
            setDeviceQuality('audio-only');
            setQualityLabel('Virtual Interview Session');
            setConnected(true);
          }
        }
      }
    };

    void acquireMedia();

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const toggleMic = () => {
    onPlaySound?.();
    const next = !micMuted;
    setMicMuted(next);
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
    }
  };

  const toggleCamera = () => {
    onPlaySound?.();
    const next = !cameraOff;
    setCameraOff(next);
    if (streamRef.current) {
      streamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = !next;
      });
    }
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Video interview call"
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/85 p-3 backdrop-blur-md"
    >
      <div className="flex h-full max-h-[680px] w-full max-w-[480px] flex-col overflow-hidden rounded-3xl border border-slate-700 bg-slate-900 text-white shadow-2xl">
        {/* Top Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/90 px-4 py-3 backdrop-blur-sm">
          <div>
            <div className="flex items-center gap-2">
              <span className="flex h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <p className="text-xs font-bold text-white">Live Video Interview</p>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {formatTimer(callDuration)}
              </span>
            </div>
            <p className="truncate text-[11px] text-slate-400">
              {applicantName} {gigTitle ? `· ${gigTitle}` : ''}
            </p>
          </div>

          {/* Device Quality Badge */}
          <div className="flex items-center gap-1 rounded-full border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[10px] font-semibold">
            <Sparkles className="h-3 w-3 text-emerald-400" />
            <span
              className={
                deviceQuality === 'hd'
                  ? 'text-emerald-400 font-bold'
                  : deviceQuality === 'sd'
                    ? 'text-teal-300'
                    : 'text-amber-300'
              }
            >
              {deviceQuality === 'hd'
                ? 'HD Quality'
                : deviceQuality === 'sd'
                  ? 'SD Quality'
                  : deviceQuality === 'audio-only'
                    ? 'Audio'
                    : 'Testing'}
            </span>
          </div>
        </div>

        {/* Quality status banner */}
        <div className="bg-slate-800/60 px-4 py-1.5 text-center text-[10px] text-slate-300">
          Device Quality: <strong className="text-white">{qualityLabel}</strong>
        </div>

        {/* Video Canvas Stage */}
        <div className="relative flex-1 overflow-hidden bg-slate-950">
          {/* Main Remote Applicant Stream Tile */}
          <div className="flex h-full w-full flex-col items-center justify-center p-6 text-center">
            <div className="relative">
              <div
                className={`flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-4 border-slate-700 bg-slate-800 shadow-xl transition-all duration-300 ${
                  speaking ? 'ring-4 ring-emerald-500 scale-105' : 'ring-0'
                }`}
              >
                {applicantPhotoURL ? (
                  <img
                    src={applicantPhotoURL}
                    alt={applicantName}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <User className="h-12 w-12 text-slate-400" />
                )}
              </div>
              {speaking && (
                <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[9px] font-bold text-white shadow-sm">
                  <Volume2 className="h-2.5 w-2.5" />
                  Speaking
                </span>
              )}
            </div>

            <h3 className="mt-4 font-display text-base font-bold text-white">{applicantName}</h3>
            {applicantTrade && (
              <p className="mt-0.5 text-xs text-emerald-400 font-semibold">{applicantTrade}</p>
            )}
            <p className="mt-1 text-[11px] text-slate-400">
              {connected ? 'Applicant audio connected' : 'Connecting interview audio & video...'}
            </p>
          </div>

          {/* Local Camera Picture-in-Picture Tile (Bottom-Right) */}
          <div className="absolute right-3 bottom-3 h-32 w-24 overflow-hidden rounded-2xl border-2 border-slate-700 bg-slate-900 shadow-2xl transition hover:border-slate-500 sm:h-36 sm:w-28">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className={`h-full w-full object-cover [transform:scaleX(-1)] ${
                cameraOff ? 'hidden' : 'block'
              }`}
            />
            {cameraOff && (
              <div className="flex h-full w-full flex-col items-center justify-center bg-slate-800 p-2 text-center">
                <CameraOff className="h-5 w-5 text-slate-500" />
                <span className="mt-1 text-[9px] text-slate-400">Camera off</span>
              </div>
            )}
            <div className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[8px] font-semibold text-slate-300">
              You {micMuted ? '(Muted)' : ''}
            </div>
          </div>
        </div>

        {/* Bottom Call Controls */}
        <div className="flex shrink-0 items-center justify-around border-t border-slate-800 bg-slate-900/95 px-4 py-3.5 backdrop-blur-sm">
          {/* Mic Mute Button */}
          <button
            type="button"
            onClick={toggleMic}
            aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
            title={micMuted ? 'Unmute' : 'Mute'}
            className={`flex h-11 w-11 items-center justify-center rounded-full transition active:scale-95 ${
              micMuted
                ? 'bg-amber-600 text-white hover:bg-amber-700'
                : 'bg-slate-800 text-white hover:bg-slate-700'
            }`}
          >
            {micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          {/* Camera Toggle Button */}
          <button
            type="button"
            onClick={toggleCamera}
            aria-label={cameraOff ? 'Turn camera on' : 'Turn camera off'}
            title={cameraOff ? 'Camera On' : 'Camera Off'}
            className={`flex h-11 w-11 items-center justify-center rounded-full transition active:scale-95 ${
              cameraOff
                ? 'bg-amber-600 text-white hover:bg-amber-700'
                : 'bg-slate-800 text-white hover:bg-slate-700'
            }`}
          >
            {cameraOff ? <CameraOff className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
          </button>

          {/* Accept Applicant during interview */}
          {onAccept && (
            <button
              type="button"
              disabled={acceptedInsideCall}
              onClick={() => {
                onPlaySound?.();
                setAcceptedInsideCall(true);
                onAccept();
              }}
              title="Accept applicant"
              className="inline-flex h-11 items-center gap-1.5 rounded-full bg-emerald-600 px-4 text-xs font-bold text-white shadow-md transition hover:bg-emerald-500 active:scale-95 disabled:opacity-70"
            >
              {acceptedInsideCall ? (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Accepted
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" />
                  Hire / Accept
                </>
              )}
            </button>
          )}

          {/* End Call Button */}
          <button
            type="button"
            onClick={() => {
              onPlaySound?.();
              onEndCall();
            }}
            aria-label="End interview call"
            title="End call"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-red-600 text-white shadow-md transition hover:bg-red-700 active:scale-95"
          >
            <PhoneOff className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
