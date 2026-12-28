import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  ListPlus,
  Mic,
  MicOff,
  PhoneOff,
  RefreshCw,
  Sparkles,
  User,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { doc, db, getDoc, onSnapshot, updateDoc } from '../lib/supabaseData';
import { ensureSupabaseClient, supabase } from '../lib/supabase';

export interface ActiveCallSignal {
  callId: string;
  status: 'ringing' | 'accepted' | 'rejected' | 'ended';
  mode?: 'video' | 'audio';
  callerId?: string;
  callerName?: string;
  callerPhotoURL?: string | null;
  calleeId?: string;
  calleeName?: string;
  calleePhotoURL?: string | null;
  serviceTitle?: string;
  offerSdp?: { type: RTCSdpType; sdp: string } | null;
  answerSdp?: { type: RTCSdpType; sdp: string } | null;
  callerIce?: Array<{ candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null }>;
  calleeIce?: Array<{ candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null }>;
  callerMuted?: boolean;
  callerCameraOff?: boolean;
  calleeMuted?: boolean;
  calleeCameraOff?: boolean;
  updatedAt?: string;
}

interface VideoInterviewModalProps {
  requestId: string;
  callId: string;
  role: 'caller' | 'callee';
  localUser: {
    id: string;
    name: string;
    photoURL?: string;
  };
  remoteUser: {
    id: string;
    name: string;
    photoURL?: string;
    trade?: string;
  };
  gigTitle?: string;
  initialActiveCall?: ActiveCallSignal | null;
  onEndCall: () => void;
  onShortlist?: () => Promise<void> | void;
  onAccept?: () => Promise<void> | void;
  onHire?: () => Promise<void> | void;
  requestStatus?: string;
  onPlaySound?: () => void;
}

type DeviceQualityLevel = 'detecting' | 'hd' | 'sd' | 'low' | 'audio-only';

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    {
      urls: 'turn:openrelay.metered.ca:80',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
    {
      urls: 'turn:openrelay.metered.ca:443?transport=tcp',
      username: 'openrelayproject',
      credential: 'openrelayproject',
    },
  ],
  iceCandidatePoolSize: 4,
};

function mergeSignalIntoCache(
  prev: ActiveCallSignal | null,
  incoming: ActiveCallSignal
): ActiveCallSignal {
  if (!prev || prev.callId !== incoming.callId) return incoming;
  const rank: Record<string, number> = {
    ringing: 1,
    accepted: 2,
    rejected: 3,
    ended: 3,
  };
  const nextStatus =
    (rank[prev.status] || 0) > (rank[incoming.status] || 0)
      ? prev.status
      : incoming.status || prev.status;

  const mergeIce = (
    a?: Array<{ candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null }>,
    b?: Array<{ candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null }>
  ) => {
    const out: Array<{ candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null }> = [];
    const seen = new Set<string>();
    for (const item of [...(a || []), ...(b || [])]) {
      if (item?.candidate && !seen.has(item.candidate)) {
        seen.add(item.candidate);
        out.push(item);
      }
    }
    return out;
  };

  return {
    ...prev,
    ...incoming,
    status: nextStatus,
    offerSdp: incoming.offerSdp?.sdp ? incoming.offerSdp : prev.offerSdp ?? null,
    answerSdp: incoming.answerSdp?.sdp ? incoming.answerSdp : prev.answerSdp ?? null,
    callerIce: mergeIce(prev.callerIce, incoming.callerIce),
    calleeIce: mergeIce(prev.calleeIce, incoming.calleeIce),
    callerMuted:
      typeof incoming.callerMuted === 'boolean' ? incoming.callerMuted : prev.callerMuted,
    callerCameraOff:
      typeof incoming.callerCameraOff === 'boolean'
        ? incoming.callerCameraOff
        : prev.callerCameraOff,
    calleeMuted:
      typeof incoming.calleeMuted === 'boolean' ? incoming.calleeMuted : prev.calleeMuted,
    calleeCameraOff:
      typeof incoming.calleeCameraOff === 'boolean'
        ? incoming.calleeCameraOff
        : prev.calleeCameraOff,
  };
}

export function VideoInterviewModal({
  requestId,
  callId,
  role,
  localUser,
  remoteUser,
  gigTitle,
  initialActiveCall,
  onEndCall,
  onShortlist,
  onAccept,
  onHire,
  requestStatus,
  onPlaySound,
}: VideoInterviewModalProps) {
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);

  const remoteDescSetRef = useRef(false);
  const offerHandledRef = useRef(false);
  const answerHandledRef = useRef(false);
  const endedBySelfRef = useRef(false);
  const endedHandledRef = useRef(false);
  const appliedIceKeysRef = useRef<Set<string>>(new Set());
  const queuedIceRef = useRef<RTCIceCandidateInit[]>([]);
  const localIceBufferRef = useRef<
    Array<{ candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null }>
  >([]);
  const iceFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const broadcastRef = useRef<BroadcastChannel | null>(null);
  const realtimeChannelRef = useRef<any>(null);
  const latestSignalRef = useRef<ActiveCallSignal | null>(initialActiveCall ?? null);
  const micMutedRef = useRef(false);
  const cameraOffRef = useRef(false);
  const peerReceivingWebRtcVideoRef = useRef(false);
  const callStateRef = useRef<'ringing' | 'connecting' | 'connected' | 'rejected' | 'ended'>(
    role === 'caller' ? 'ringing' : 'connecting'
  );

  const [deviceQuality, setDeviceQuality] = useState<DeviceQualityLevel>('detecting');
  const [qualityLabel, setQualityLabel] = useState<string>('Detecting camera & mic...');
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [hasLocalVideoTrack, setHasLocalVideoTrack] = useState(false);
  const [callDuration, setCallDuration] = useState(0);
  const [callState, setCallState] = useState<'ringing' | 'connecting' | 'connected' | 'rejected' | 'ended'>(
    role === 'caller' ? 'ringing' : 'connecting'
  );
  const [hasRemoteStream, setHasRemoteStream] = useState(false);
  const [hasRemoteVideoTrack, setHasRemoteVideoTrack] = useState(false);
  const [remoteVideoPlaying, setRemoteVideoPlaying] = useState(false);
  const [remoteFrameUrl, setRemoteFrameUrl] = useState<string | null>(null);
  const [audioAutoplayBlocked, setAudioAutoplayBlocked] = useState(false);
  const [remoteMuted, setRemoteMuted] = useState(false);
  const [remoteCameraOff, setRemoteCameraOff] = useState(false);
  const [swappedView, setSwappedView] = useState(false);
  const [actionTaken, setActionTaken] = useState<'shortlisted' | 'accepted' | 'hired' | null>(null);

  useEffect(() => {
    callStateRef.current = callState;
  }, [callState]);

  const normalizedStatus = String(requestStatus || '').toLowerCase();
  const isShortlisted = actionTaken === 'shortlisted' || normalizedStatus === 'shortlisted';
  const isAccepted = actionTaken === 'accepted' || normalizedStatus === 'accepted';
  const isHired = actionTaken === 'hired' || normalizedStatus === 'hired';

  const sendRealtimeBroadcast = (event: string, payload: Record<string, any>) => {
    try {
      broadcastRef.current?.postMessage({ type: event, callId, ...payload });
    } catch {}
    try {
      if (realtimeChannelRef.current) {
        void realtimeChannelRef.current.send({
          type: 'broadcast',
          event,
          payload: { callId, senderId: localUser.id, senderRole: role, ...payload },
        });
      }
    } catch {}
  };

  const syncVideoElements = () => {
    const localEl = localVideoRef.current;
    const remoteEl = remoteVideoRef.current;
    if (localEl && localStreamRef.current) {
      if (localEl.srcObject !== localStreamRef.current) {
        localEl.srcObject = localStreamRef.current;
      }
      localEl.muted = true;
      localEl.play().catch(() => {});
    }
    if (remoteEl && remoteStreamRef.current) {
      if (remoteEl.srcObject !== remoteStreamRef.current) {
        remoteEl.srcObject = remoteStreamRef.current;
      }
      remoteEl.play().catch((err: any) => {
        if (err?.name === 'NotAllowedError') {
          remoteEl.muted = true;
          setAudioAutoplayBlocked(true);
          remoteEl.play().catch(() => {});
        }
      });
    }
  };

  useEffect(() => {
    syncVideoElements();
  }, [
    swappedView,
    hasLocalVideoTrack,
    hasRemoteStream,
    hasRemoteVideoTrack,
    cameraOff,
    remoteCameraOff,
  ]);

  // Call duration timer
  useEffect(() => {
    if (callState !== 'connected') return;
    const timer = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [callState]);

  const flushPendingRemoteIce = async (pc: RTCPeerConnection) => {
    if (!remoteDescSetRef.current) return;
    const list = queuedIceRef.current.splice(0, queuedIceRef.current.length);
    for (const candidate of list) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {}
    }
  };

  const applyRemoteIceList = async (
    pc: RTCPeerConnection,
    iceList?: Array<{ candidate: string; sdpMid?: string | null; sdpMLineIndex?: number | null }>
  ) => {
    if (!Array.isArray(iceList)) return;
    for (const item of iceList) {
      if (!item || typeof item.candidate !== 'string' || !item.candidate) continue;
      if (appliedIceKeysRef.current.has(item.candidate)) continue;
      appliedIceKeysRef.current.add(item.candidate);
      const init: RTCIceCandidateInit = {
        candidate: item.candidate,
        sdpMid: item.sdpMid ?? null,
        sdpMLineIndex: item.sdpMLineIndex ?? null,
      };
      if (remoteDescSetRef.current) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(init));
        } catch {}
      } else {
        queuedIceRef.current.push(init);
      }
    }
  };

  const pushActiveCallPatch = async (patch: Partial<ActiveCallSignal>) => {
    const payload = {
      ...patch,
      callId,
      updatedAt: new Date().toISOString(),
    };
    sendRealtimeBroadcast('signal', { patch: payload });
    try {
      await updateDoc(doc(db, 'hireRequests', requestId), {
        activeCall: payload,
      });
    } catch {}
  };

  const scheduleFlushLocalIce = () => {
    if (iceFlushTimerRef.current) return;
    iceFlushTimerRef.current = setTimeout(() => {
      iceFlushTimerRef.current = null;
      const batch = localIceBufferRef.current.slice();
      if (batch.length === 0) return;
      if (role === 'caller') {
        void pushActiveCallPatch({ callerIce: batch });
      } else {
        void pushActiveCallPatch({ calleeIce: batch });
      }
    }, 220);
  };

  const processIncomingCallSignal = async (rawSignal?: ActiveCallSignal | null) => {
    if (!rawSignal || rawSignal.callId !== callId) return;
    const signal = mergeSignalIntoCache(latestSignalRef.current, rawSignal);
    latestSignalRef.current = signal;

    if (role === 'caller') {
      setRemoteMuted(Boolean(signal.calleeMuted));
      const off = Boolean(signal.calleeCameraOff);
      setRemoteCameraOff(off);
      if (off) setRemoteFrameUrl(null);
    } else {
      setRemoteMuted(Boolean(signal.callerMuted));
      const off = Boolean(signal.callerCameraOff);
      setRemoteCameraOff(off);
      if (off) setRemoteFrameUrl(null);
    }

    if (signal.status === 'rejected' && !endedBySelfRef.current) {
      setCallState('rejected');
      if (!endedHandledRef.current) {
        endedHandledRef.current = true;
        setTimeout(() => onEndCall(), 1100);
      }
      return;
    }

    if (signal.status === 'ended' && !endedBySelfRef.current) {
      setCallState('ended');
      if (!endedHandledRef.current) {
        endedHandledRef.current = true;
        setTimeout(() => onEndCall(), 600);
      }
      return;
    }

    const pc = pcRef.current;
    if (!pc) return;

    if (role === 'caller') {
      if (signal.status === 'accepted') {
        setCallState((prev) => (prev === 'ringing' ? 'connecting' : prev));
      }
      if (signal.answerSdp?.sdp && !answerHandledRef.current) {
        answerHandledRef.current = true;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.answerSdp));
          remoteDescSetRef.current = true;
          await flushPendingRemoteIce(pc);
        } catch (err) {
          console.warn('Failed setting remote answer SDP:', err);
          answerHandledRef.current = false;
        }
      }
      await applyRemoteIceList(pc, signal.calleeIce);
    } else {
      if (signal.offerSdp?.sdp && !offerHandledRef.current) {
        offerHandledRef.current = true;
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(signal.offerSdp));
          remoteDescSetRef.current = true;
          await flushPendingRemoteIce(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await pushActiveCallPatch({
            status: 'accepted',
            answerSdp: { type: answer.type, sdp: answer.sdp || '' },
            calleeMuted: micMutedRef.current,
            calleeCameraOff: cameraOffRef.current,
          });
        } catch (err) {
          console.warn('Failed answering WebRTC offer:', err);
          offerHandledRef.current = false;
        }
      }
      await applyRemoteIceList(pc, signal.callerIce);
    }
  };

  // Setup local media + RTCPeerConnection + Realtime Broadcast + DB signaling listener
  useEffect(() => {
    let cancelled = false;
    endedBySelfRef.current = false;
    endedHandledRef.current = false;
    remoteDescSetRef.current = false;
    offerHandledRef.current = false;
    answerHandledRef.current = false;
    peerReceivingWebRtcVideoRef.current = false;
    appliedIceKeysRef.current.clear();
    queuedIceRef.current = [];
    localIceBufferRef.current = [];

    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(`casually_webrtc_${requestId}`);
      broadcastRef.current = bc;
      bc.onmessage = (ev) => {
        if (cancelled || !ev?.data || ev.data.callId !== callId) return;
        if (ev.data.type === 'signal' && ev.data.patch) {
          void processIncomingCallSignal(ev.data.patch as ActiveCallSignal);
        } else if (
          ev.data.type === 'video-frame' &&
          ev.data.senderRole !== role &&
          typeof ev.data.frame === 'string'
        ) {
          setHasRemoteStream(true);
          setHasRemoteVideoTrack(true);
          setCallState('connected');
          setRemoteFrameUrl(ev.data.frame);
        } else if (
          ev.data.type === 'webrtc-video-ack' &&
          ev.data.senderRole !== role
        ) {
          peerReceivingWebRtcVideoRef.current = true;
        }
      };
    }

    const setupRealtimeBroadcast = async () => {
      const client = (await ensureSupabaseClient()) || supabase;
      if (!client || cancelled) return;
      const ch = client
        .channel(`webrtc_live_${requestId}`, {
          config: { broadcast: { self: false } },
        })
        .on('broadcast', { event: 'signal' }, ({ payload }) => {
          if (cancelled || !payload || payload.callId !== callId) return;
          if (payload.patch) {
            void processIncomingCallSignal(payload.patch as ActiveCallSignal);
          }
        })
        .on('broadcast', { event: 'video-frame' }, ({ payload }) => {
          if (
            cancelled ||
            !payload ||
            payload.callId !== callId ||
            payload.senderRole === role ||
            typeof payload.frame !== 'string'
          ) {
            return;
          }
          setHasRemoteStream(true);
          setHasRemoteVideoTrack(true);
          setCallState('connected');
          setRemoteFrameUrl(payload.frame);
        })
        .on('broadcast', { event: 'webrtc-video-ack' }, ({ payload }) => {
          if (cancelled || !payload || payload.callId !== callId || payload.senderRole === role) {
            return;
          }
          peerReceivingWebRtcVideoRef.current = true;
        })
        .subscribe();
      if (cancelled) {
        client.removeChannel(ch).catch(() => {});
        return;
      }
      realtimeChannelRef.current = ch;
    };

    void setupRealtimeBroadcast();

    const setupCall = async () => {
      let acquiredStream: MediaStream | null = null;
      let initialCamOff = false;

      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        try {
          acquiredStream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: 'user',
              width: { ideal: 1280 },
              height: { ideal: 720 },
              frameRate: { ideal: 30 },
            },
            audio: true,
          });
          const width = acquiredStream.getVideoTracks()[0]?.getSettings?.()?.width || 1280;
          if (!cancelled) {
            if (width >= 1080) {
              setDeviceQuality('hd');
              setQualityLabel('Full HD (1080p) · Two-Way Live Video');
            } else if (width >= 720) {
              setDeviceQuality('hd');
              setQualityLabel('HD Quality (720p) · Two-Way Live Video');
            } else {
              setDeviceQuality('sd');
              setQualityLabel('Standard Quality (480p) · Live Video');
            }
          }
        } catch {
          try {
            acquiredStream = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
              audio: true,
            });
            if (!cancelled) {
              setDeviceQuality('sd');
              setQualityLabel('Standard Definition · Live Video');
            }
          } catch {
            try {
              acquiredStream = await navigator.mediaDevices.getUserMedia({
                video: false,
                audio: true,
              });
              initialCamOff = true;
              cameraOffRef.current = true;
              if (!cancelled) {
                setCameraOff(true);
                setDeviceQuality('audio-only');
                setQualityLabel('Audio Connected · Camera unavailable');
              }
            } catch {
              initialCamOff = true;
              cameraOffRef.current = true;
              if (!cancelled) {
                setCameraOff(true);
                setDeviceQuality('audio-only');
                setQualityLabel('Receiving Video · No local mic/camera');
              }
            }
          }
        }
      } else {
        initialCamOff = true;
        cameraOffRef.current = true;
        setCameraOff(true);
        setDeviceQuality('audio-only');
        setQualityLabel('No camera API on device');
      }

      if (cancelled) {
        acquiredStream?.getTracks().forEach((t) => t.stop());
        return;
      }

      localStreamRef.current = acquiredStream;
      const hasLocalVid = Boolean(acquiredStream?.getVideoTracks().length);
      setHasLocalVideoTrack(hasLocalVid);
      syncVideoElements();

      const pc = new RTCPeerConnection(RTC_CONFIG);
      pcRef.current = pc;

      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;

      if (acquiredStream) {
        acquiredStream.getTracks().forEach((track) => {
          pc.addTrack(track, acquiredStream!);
        });
      }
      // Ensure transceivers exist to receive both video and audio even if local device is audio-only/no-cam
      if (!hasLocalVid) {
        try {
          pc.addTransceiver('video', { direction: 'recvonly' });
        } catch {}
      }
      if (!acquiredStream?.getAudioTracks().length) {
        try {
          pc.addTransceiver('audio', { direction: 'recvonly' });
        } catch {}
      }

      const attachIncomingTrack = (track: MediaStreamTrack) => {
        if (!remoteStream.getTracks().some((ex) => ex.id === track.id)) {
          remoteStream.addTrack(track);
        }
        if (track.kind === 'video') {
          setHasRemoteVideoTrack(true);
          track.onunmute = () => {
            if (cancelled) return;
            setHasRemoteVideoTrack(true);
            syncVideoElements();
          };
        }
        setHasRemoteStream(true);
        setCallState('connected');
        syncVideoElements();
      };

      pc.ontrack = (event) => {
        if (cancelled) return;
        const incomingStream = event.streams && event.streams.length > 0 ? event.streams[0] : null;
        if (incomingStream) {
          incomingStream.getTracks().forEach((t) => attachIncomingTrack(t));
          incomingStream.onaddtrack = (ev) => {
            if (!cancelled && ev.track) attachIncomingTrack(ev.track);
          };
        }
        if (event.track) {
          attachIncomingTrack(event.track);
        }
      };

      pc.onicecandidate = (event) => {
        if (cancelled || !event.candidate) return;
        const serialized = {
          candidate: event.candidate.candidate,
          sdpMid: event.candidate.sdpMid,
          sdpMLineIndex: event.candidate.sdpMLineIndex,
        };
        localIceBufferRef.current.push(serialized);
        scheduleFlushLocalIce();
      };

      pc.onconnectionstatechange = () => {
        if (cancelled) return;
        if (pc.connectionState === 'connected') {
          setCallState('connected');
          syncVideoElements();
        } else if (pc.connectionState === 'failed') {
          try {
            pc.restartIce?.();
          } catch {}
        }
      };

      pc.oniceconnectionstatechange = () => {
        if (cancelled) return;
        if (pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') {
          setCallState('connected');
          syncVideoElements();
        } else if (pc.iceConnectionState === 'failed') {
          try {
            pc.restartIce?.();
          } catch {}
        }
      };

      if (role === 'caller') {
        try {
          const offer = await pc.createOffer({
            offerToReceiveAudio: true,
            offerToReceiveVideo: true,
          });
          await pc.setLocalDescription(offer);
          if (cancelled) return;
          await pushActiveCallPatch({
            callId,
            status: 'ringing',
            mode: 'video',
            callerId: localUser.id,
            callerName: localUser.name,
            callerPhotoURL: localUser.photoURL || null,
            calleeId: remoteUser.id,
            calleeName: remoteUser.name,
            calleePhotoURL: remoteUser.photoURL || null,
            serviceTitle: gigTitle || 'Casual Gig',
            offerSdp: { type: offer.type, sdp: offer.sdp || '' },
            answerSdp: null,
            callerIce: [],
            calleeIce: [],
            callerMuted: false,
            callerCameraOff: initialCamOff,
            calleeMuted: false,
            calleeCameraOff: false,
          });
          if (latestSignalRef.current) {
            await processIncomingCallSignal(latestSignalRef.current);
          }
        } catch (err) {
          console.warn('Failed creating WebRTC offer:', err);
        }
      } else {
        const pending = latestSignalRef.current || initialActiveCall;
        if (pending) {
          await processIncomingCallSignal(pending);
        }
      }
    };

    void setupCall();

    // Real-time document listener on hireRequests/{requestId}
    const unsubDoc = onSnapshot(doc(db, 'hireRequests', requestId), (snap) => {
      if (cancelled || !snap.exists()) return;
      const data = snap.data();
      if (data?.activeCall) {
        void processIncomingCallSignal(data.activeCall as ActiveCallSignal);
      }
    });

    // Safety poll every 1.2s while connecting/ringing in case table Realtime publication is off
    const pollTimer = setInterval(async () => {
      if (cancelled) return;
      try {
        const snap = await getDoc(doc(db, 'hireRequests', requestId));
        if (!cancelled && snap.exists()) {
          const data = snap.data();
          if (data?.activeCall) {
            await processIncomingCallSignal(data.activeCall as ActiveCallSignal);
          }
        }
      } catch {}
    }, 1200);

    return () => {
      cancelled = true;
      unsubDoc();
      clearInterval(pollTimer);
      if (iceFlushTimerRef.current) {
        clearTimeout(iceFlushTimerRef.current);
        iceFlushTimerRef.current = null;
      }
      if (broadcastRef.current) {
        broadcastRef.current.close();
        broadcastRef.current = null;
      }
      if (realtimeChannelRef.current) {
        const ch = realtimeChannelRef.current;
        realtimeChannelRef.current = null;
        if (supabase) {
          supabase.removeChannel(ch).catch(() => {});
        }
      }
      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      remoteStreamRef.current = null;
    };
  }, [requestId, callId, role]);

  // Monitor remote <video> live frame decoding & keep playback alive
  useEffect(() => {
    const checker = setInterval(() => {
      const el = remoteVideoRef.current;
      if (el && el.srcObject && el.videoWidth > 0 && el.videoHeight > 0 && !el.paused && !el.ended) {
        setRemoteVideoPlaying(true);
        setHasRemoteStream(true);
        setHasRemoteVideoTrack(true);
        setCallState('connected');
        sendRealtimeBroadcast('webrtc-video-ack', {});
      } else if (el && el.srcObject && remoteStreamRef.current?.getVideoTracks().length) {
        el.play().catch((err: any) => {
          if (err?.name === 'NotAllowedError') {
            el.muted = true;
            setAudioAutoplayBlocked(true);
            el.play().catch(() => {});
          }
        });
      }
    }, 450);
    return () => clearInterval(checker);
  }, []);

  // Low-bandwidth Realtime live-frame stream ONLY until peer confirms native WebRTC video is rendering
  useEffect(() => {
    if (!hasLocalVideoTrack || cameraOff) return;
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const timer = setInterval(() => {
      if (cameraOffRef.current || peerReceivingWebRtcVideoRef.current) return;
      if (callStateRef.current === 'ringing' || callStateRef.current === 'rejected' || callStateRef.current === 'ended') {
        return;
      }
      const videoEl = localVideoRef.current;
      if (!videoEl || videoEl.readyState < 2 || videoEl.videoWidth === 0) return;
      try {
        const aspect = videoEl.videoWidth / Math.max(1, videoEl.videoHeight);
        const w = 320;
        const h = Math.max(180, Math.round(w / Math.max(0.5, aspect)));
        if (canvas.height !== h) canvas.height = h;
        ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
        const frame = canvas.toDataURL('image/jpeg', 0.62);
        sendRealtimeBroadcast('video-frame', { frame });
      } catch {}
    }, 200);

    return () => clearInterval(timer);
  }, [hasLocalVideoTrack, cameraOff]);

  const toggleMic = () => {
    onPlaySound?.();
    const next = !micMuted;
    micMutedRef.current = next;
    setMicMuted(next);
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !next;
      });
    }
    if (role === 'caller') {
      void pushActiveCallPatch({ callerMuted: next });
    } else {
      void pushActiveCallPatch({ calleeMuted: next });
    }
  };

  const toggleCamera = () => {
    onPlaySound?.();
    const next = !cameraOff;
    cameraOffRef.current = next;
    setCameraOff(next);
    if (localStreamRef.current) {
      localStreamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = !next;
      });
    }
    if (role === 'caller') {
      void pushActiveCallPatch({ callerCameraOff: next });
    } else {
      void pushActiveCallPatch({ calleeCameraOff: next });
    }
  };

  const handleUnmuteAudio = () => {
    onPlaySound?.();
    const el = remoteVideoRef.current;
    if (el) {
      el.muted = false;
      el.play().catch(() => {});
    }
    setAudioAutoplayBlocked(false);
  };

  const handleHangUp = async () => {
    onPlaySound?.();
    endedBySelfRef.current = true;
    await pushActiveCallPatch({ status: 'ended' });
    onEndCall();
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const s = sec % 60;
    return `${mins.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const hasRemoteLiveVisual =
    !remoteCameraOff &&
    (remoteVideoPlaying || (hasRemoteStream && hasRemoteVideoTrack) || Boolean(remoteFrameUrl));
  const showRemoteVideoEl =
    !remoteCameraOff && (remoteVideoPlaying || (hasRemoteStream && hasRemoteVideoTrack));
  const showRemoteFallbackFrame =
    !remoteCameraOff && !remoteVideoPlaying && Boolean(remoteFrameUrl);
  const showLocalVideo = hasLocalVideoTrack && !cameraOff;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Live two-way video call"
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/90 p-2 sm:p-4 backdrop-blur-md"
    >
      <div className="flex h-full max-h-[720px] w-full max-w-[520px] flex-col overflow-hidden rounded-3xl border border-slate-700 bg-slate-900 text-white shadow-2xl">
        {/* Top Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-slate-800 bg-slate-900/95 px-4 py-3 backdrop-blur-sm">
          <div className="min-w-0 flex-1 pr-2">
            <div className="flex items-center gap-2">
              <span
                className={`flex h-2 w-2 rounded-full ${
                  callState === 'connected'
                    ? 'bg-emerald-400 animate-pulse'
                    : callState === 'rejected' || callState === 'ended'
                      ? 'bg-red-400'
                      : 'bg-amber-400 animate-ping'
                }`}
              />
              <p className="text-xs font-bold text-white">
                {callState === 'connected'
                  ? 'Live Video Call'
                  : callState === 'ringing'
                    ? `Calling ${remoteUser.name}...`
                    : callState === 'rejected'
                      ? 'Call Declined'
                      : callState === 'ended'
                        ? 'Call Ended'
                        : 'Connecting Video...'}
              </p>
              {callState === 'connected' && (
                <span className="font-mono text-[11px] text-emerald-300 tabular-nums">
                  {formatTimer(callDuration)}
                </span>
              )}
            </div>
            <p className="truncate text-[11px] text-slate-400">
              {remoteUser.name}
              {gigTitle ? ` · ${gigTitle}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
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
                  ? 'HD'
                  : deviceQuality === 'sd'
                    ? 'SD'
                    : deviceQuality === 'audio-only'
                      ? 'Audio'
                      : '...'}
              </span>
            </div>
          </div>
        </div>

        {/* Quality status banner */}
        <div className="bg-slate-800/60 px-4 py-1 text-center text-[10px] text-slate-300">
          {qualityLabel}
        </div>

        {/* Two-Way Video Stage */}
        <div className="relative flex-1 overflow-hidden bg-slate-950">
          {/* Remote Live Video Element (never display:none so frames always decode immediately) */}
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            onLoadedMetadata={() => syncVideoElements()}
            onPlaying={() => {
              setRemoteVideoPlaying(true);
              setHasRemoteStream(true);
              setHasRemoteVideoTrack(true);
              setCallState('connected');
              sendRealtimeBroadcast('webrtc-video-ack', {});
            }}
            className={
              swappedView
                ? `absolute right-3 bottom-3 z-20 h-36 w-26 rounded-2xl border-2 border-slate-700 bg-slate-900 object-cover shadow-2xl transition-opacity ${
                    showRemoteVideoEl ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`
                : `h-full w-full object-cover transition-opacity ${
                    showRemoteVideoEl ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`
            }
          />

          {/* Realtime Live Frame Fallback (only visible until WebRTC video starts playing) */}
          {showRemoteFallbackFrame && remoteFrameUrl && (
            <img
              src={remoteFrameUrl}
              alt={`${remoteUser.name} live video`}
              className={
                swappedView
                  ? 'absolute right-3 bottom-3 z-20 h-36 w-26 rounded-2xl border-2 border-slate-700 bg-slate-900 object-cover shadow-2xl'
                  : 'absolute inset-0 z-10 h-full w-full object-cover'
              }
            />
          )}

          {/* Local Self-View Video Element */}
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            onLoadedMetadata={() => syncVideoElements()}
            className={
              swappedView
                ? `absolute inset-0 h-full w-full object-cover [transform:scaleX(-1)] transition-opacity ${
                    showLocalVideo ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`
                : `absolute right-3 bottom-3 z-20 h-36 w-26 rounded-2xl border-2 border-slate-600 bg-slate-900 object-cover shadow-2xl [transform:scaleX(-1)] transition-opacity ${
                    showLocalVideo ? 'opacity-100' : 'opacity-0 pointer-events-none'
                  }`
            }
          />

          {/* Remote Fallback Overlay when remote camera is off or still ringing/connecting */}
          {!swappedView && !hasRemoteLiveVisual && (
            <div className="absolute inset-0 z-10 flex h-full w-full flex-col items-center justify-center p-6 text-center">
              <div className="relative">
                <div
                  className={`flex h-28 w-28 items-center justify-center overflow-hidden rounded-full border-4 border-slate-700 bg-slate-800 shadow-xl ${
                    callState === 'ringing' || callState === 'connecting'
                      ? 'ring-4 ring-emerald-500/60 animate-pulse'
                      : ''
                  }`}
                >
                  {remoteUser.photoURL ? (
                    <img
                      src={remoteUser.photoURL}
                      alt={remoteUser.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <User className="h-12 w-12 text-slate-400" />
                  )}
                </div>
                {callState === 'connected' && !remoteMuted && (
                  <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[9px] font-bold text-white shadow-sm">
                    <Volume2 className="h-2.5 w-2.5" />
                    Connected
                  </span>
                )}
              </div>

              <h3 className="mt-4 font-display text-base font-bold text-white">{remoteUser.name}</h3>
              {remoteUser.trade && (
                <p className="mt-0.5 text-xs font-semibold text-emerald-400">{remoteUser.trade}</p>
              )}
              <p className="mt-1.5 text-[11px] text-slate-400">
                {callState === 'ringing'
                  ? `Waiting for ${remoteUser.name} to answer...`
                  : callState === 'connecting'
                    ? 'Connecting live camera feed...'
                    : callState === 'rejected'
                      ? `${remoteUser.name} declined the call`
                      : callState === 'ended'
                        ? 'Call ended'
                        : remoteCameraOff
                          ? 'Camera is turned off'
                          : 'Audio connected · Waiting for camera feed'}
              </p>
            </div>
          )}

          {/* LIVE Badge + Tap-to-Unmute Audio Control (Top-Left) */}
          <div className="absolute top-3 left-3 z-20 flex items-center gap-2">
            {hasRemoteLiveVisual && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-600/90 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-white shadow-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" />
                LIVE
              </span>
            )}
            {audioAutoplayBlocked && (
              <button
                type="button"
                onClick={handleUnmuteAudio}
                className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-1 text-[10px] font-bold text-slate-950 shadow-md transition hover:bg-amber-400"
              >
                <VolumeX className="h-3 w-3" />
                Tap for Audio
              </button>
            )}
          </div>

          {/* Main Stage Name + Mute Pill (Bottom-Left) */}
          <div className="pointer-events-none absolute bottom-3 left-3 z-20 flex items-center gap-1.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
            <Video className="h-3 w-3 text-emerald-400" />
            <span>{swappedView ? 'You (Local)' : remoteUser.name}</span>
            {!swappedView && remoteMuted && (
              <span className="rounded bg-amber-600/90 px-1.5 py-0.2 text-[9px]">Muted</span>
            )}
          </div>

          {/* Clickable PiP Fallback & Swap Button (Bottom-Right) */}
          <button
            type="button"
            onClick={() => {
              onPlaySound?.();
              setSwappedView((prev) => !prev);
            }}
            title="Tap to swap main & self view"
            aria-label="Swap video views"
            className={`absolute right-3 bottom-3 z-30 h-36 w-26 overflow-hidden rounded-2xl border-2 transition hover:border-emerald-400 ${
              (swappedView ? hasRemoteLiveVisual : showLocalVideo)
                ? 'border-transparent bg-transparent'
                : 'border-slate-700 bg-slate-800/95'
            }`}
          >
            {!(swappedView ? hasRemoteLiveVisual : showLocalVideo) && (
              <div className="flex h-full w-full flex-col items-center justify-center p-2 text-center">
                <CameraOff className="h-5 w-5 text-slate-400" />
                <span className="mt-1 text-[9px] text-slate-300">
                  {swappedView ? remoteUser.name : 'Camera off'}
                </span>
              </div>
            )}
            <span className="absolute top-1.5 right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-white">
              <RefreshCw className="h-2.5 w-2.5" />
            </span>
            <span className="absolute bottom-1 left-1 rounded bg-black/65 px-1.5 py-0.5 text-[9px] font-semibold text-slate-200">
              {swappedView ? remoteUser.name : `You${micMuted ? ' · Muted' : ''}`}
            </span>
          </button>
        </div>

        {/* Business Pre-Hire Shortlist / Accept / Hire Strip (if caller has handlers) */}
        {role === 'caller' && (onShortlist || onAccept || onHire) && (
          <div className="flex shrink-0 items-center justify-center gap-2 border-t border-slate-800 bg-slate-900/90 px-3 py-2">
            {onShortlist && (
              <button
                type="button"
                disabled={isShortlisted}
                onClick={async () => {
                  onPlaySound?.();
                  setActionTaken('shortlisted');
                  await onShortlist();
                }}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl border border-amber-500/40 bg-amber-500/15 px-2.5 text-[11px] font-bold text-amber-300 transition hover:bg-amber-500/25 disabled:opacity-70"
              >
                <ListPlus className="h-3.5 w-3.5" />
                {isShortlisted ? 'On List ✓' : 'Add to List'}
              </button>
            )}
            {onAccept && !isHired && (
              <button
                type="button"
                disabled={isAccepted}
                onClick={async () => {
                  onPlaySound?.();
                  setActionTaken('accepted');
                  await onAccept();
                }}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600/90 px-2.5 text-[11px] font-bold text-white transition hover:bg-emerald-500 disabled:opacity-70"
              >
                <Check className="h-3.5 w-3.5" />
                {isAccepted ? 'Accepted ✓' : 'Accept'}
              </button>
            )}
            {onHire && (
              <button
                type="button"
                disabled={isHired}
                onClick={async () => {
                  onPlaySound?.();
                  await onHire();
                }}
                className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-xl bg-blue-600 px-2.5 text-[11px] font-bold text-white transition hover:bg-blue-500 disabled:opacity-70"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {isHired ? 'Hired ✓' : 'Hire Now'}
              </button>
            )}
          </div>
        )}

        {/* Bottom Call Controls */}
        <div className="flex shrink-0 items-center justify-around border-t border-slate-800 bg-slate-950 px-4 py-3.5">
          <button
            type="button"
            onClick={toggleMic}
            aria-label={micMuted ? 'Unmute microphone' : 'Mute microphone'}
            title={micMuted ? 'Unmute' : 'Mute'}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition active:scale-95 ${
              micMuted
                ? 'bg-amber-600 text-white hover:bg-amber-700'
                : 'bg-slate-800 text-white hover:bg-slate-700'
            }`}
          >
            {micMuted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={toggleCamera}
            aria-label={cameraOff ? 'Turn camera on' : 'Turn camera off'}
            title={cameraOff ? 'Camera On' : 'Camera Off'}
            className={`flex h-12 w-12 items-center justify-center rounded-full transition active:scale-95 ${
              cameraOff
                ? 'bg-amber-600 text-white hover:bg-amber-700'
                : 'bg-slate-800 text-white hover:bg-slate-700'
            }`}
          >
            {cameraOff ? <CameraOff className="h-5 w-5" /> : <Camera className="h-5 w-5" />}
          </button>

          <button
            type="button"
            onClick={() => void handleHangUp()}
            aria-label="End video call"
            title="End call"
            className="flex h-12 w-14 items-center justify-center rounded-full bg-red-600 text-white shadow-md transition hover:bg-red-700 active:scale-95"
          >
            <PhoneOff className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
