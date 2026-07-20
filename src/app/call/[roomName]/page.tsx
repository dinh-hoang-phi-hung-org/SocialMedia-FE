"use client";

import "@livekit/components-styles";

import {
  LiveKitRoom,
  ParticipantTile,
  RoomAudioRenderer,
  TrackToggle,
  useTracks,
} from "@livekit/components-react";
import { Loader2, Mic, MicOff, Phone, PhoneOff, Video, VideoOff } from "lucide-react";
import { Track } from "livekit-client";
import Image from "next/image";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TypeTransfer } from "@/shared/constants/type-transfer";
import { Button } from "@/shared/components/ui/button";
import { useSocket } from "@/shared/hooks/use-socket";
import { authProvider } from "@/shared/utils/middleware/auth-provider";
import { useTranslation } from "react-i18next";

type CallTokenState = {
  token: string;
  serverUrl: string;
};

type CallStatus = "ringing" | "connecting" | "active" | "ended";

function ConnectedCallControls({ leaveCall, isVideoCall }: { leaveCall: () => void; isVideoCall: boolean }) {
  const { t } = useTranslation();
  const cameraTracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }], {
    onlySubscribed: false,
  });
  const videoGridClass = cameraTracks.length <= 1 ? "grid-cols-1" : "grid-cols-2";

  return (
    <>
      <RoomAudioRenderer />

      {isVideoCall && cameraTracks.length > 0 && (
        <div className={`absolute inset-0 grid gap-1 bg-zinc-950 p-1 ${videoGridClass}`}>
          {cameraTracks.slice(0, 6).map((trackRef) => (
            <div key={trackRef.participant.identity} className="min-h-0 min-w-0 overflow-hidden bg-zinc-900">
              <ParticipantTile
                trackRef={trackRef}
                className="h-full w-full border-0 bg-zinc-900 [&_video]:h-full [&_video]:w-full [&_video]:object-cover"
              />
            </div>
          ))}
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 z-20 flex justify-center px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pb-8">
        <div className="flex min-h-24 items-start justify-center gap-4 rounded-lg border border-white/10 bg-zinc-900/85 px-5 py-4 shadow-2xl backdrop-blur-xl sm:gap-7 sm:px-7">
          <div className="flex w-14 flex-col items-center gap-2">
            <TrackToggle
              source={Track.Source.Microphone}
              showIcon={false}
              initialState
              aria-label={t("message:call.microphone")}
              className="group flex h-12 w-12 items-center justify-center rounded-full border-0 bg-white/15 p-0 text-white transition hover:bg-white/25 data-[lk-enabled=false]:bg-white data-[lk-enabled=false]:text-zinc-950 sm:h-14 sm:w-14"
            >
              <Mic className="h-5 w-5 group-data-[lk-enabled=false]:hidden sm:h-6 sm:w-6" />
              <MicOff className="hidden h-5 w-5 group-data-[lk-enabled=false]:block sm:h-6 sm:w-6" />
            </TrackToggle>
            <span className="text-[11px] text-white/75">{t("message:call.microphone")}</span>
          </div>

          {isVideoCall && (
            <div className="flex w-14 flex-col items-center gap-2">
              <TrackToggle
                source={Track.Source.Camera}
                showIcon={false}
                initialState
                aria-label={t("message:call.camera")}
                className="group flex h-12 w-12 items-center justify-center rounded-full border-0 bg-white/15 p-0 text-white transition hover:bg-white/25 data-[lk-enabled=false]:bg-white data-[lk-enabled=false]:text-zinc-950 sm:h-14 sm:w-14"
              >
                <Video className="h-5 w-5 group-data-[lk-enabled=false]:hidden sm:h-6 sm:w-6" />
                <VideoOff className="hidden h-5 w-5 group-data-[lk-enabled=false]:block sm:h-6 sm:w-6" />
              </TrackToggle>
              <span className="text-[11px] text-white/75">{t("message:call.camera")}</span>
            </div>
          )}

          <div className="flex w-14 flex-col items-center gap-2">
            <button
              onClick={leaveCall}
              aria-label={t("message:call.end")}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500 text-white shadow-lg transition hover:bg-red-600 sm:h-14 sm:w-14"
            >
              <PhoneOff className="h-5 w-5 sm:h-6 sm:w-6" />
            </button>
            <span className="text-[11px] text-white/75">{t("message:call.end")}</span>
          </div>
        </div>
      </div>
    </>
  );
}

export default function CallPage() {
  const { t } = useTranslation();
  const params = useParams<{ roomName: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [callToken, setCallToken] = useState<CallTokenState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [callStatus, setCallStatus] = useState<CallStatus>(
    searchParams.get("role") === "caller" && searchParams.get("group") !== "true" ? "ringing" : "active",
  );
  const [durationSeconds, setDurationSeconds] = useState(0);
  const { socket, isConnected } = useSocket();
  const hasLeftCallRef = useRef(false);
  const hasStartedOutgoingCallRef = useRef(false);

  const roomName = useMemo(() => decodeURIComponent(params.roomName), [params.roomName]);
  const role = searchParams.get("role");
  const isGroupCall = searchParams.get("group") === "true";
  const callType = searchParams.get("mode") === "video" ? "video" : "voice";
  const isVideoCall = callType === "video";
  const displayName = searchParams.get("name") || t("message:call.title");
  const avatarUrl = searchParams.get("avatar") || "/assets/images/sample-avatar.png";

  const closeCallWindow = useCallback(() => {
    window.close();
    window.setTimeout(() => router.replace("/message"), 100);
  }, [router]);

  const leaveCall = useCallback(() => {
    if (hasLeftCallRef.current) {
      return;
    }

    hasLeftCallRef.current = true;

    if (socket && isConnected) {
      socket.emit("call:end", {
        conversationUuid: roomName,
        roomName,
        endedByUuid: authProvider.getUserUuid(),
        endedByName: authProvider.getUsername() || t("message:call.unknown-user"),
        isGroupCall,
      });
    }
    closeCallWindow();
  }, [closeCallWindow, isConnected, isGroupCall, roomName, socket, t]);

  useEffect(() => {
    if (callStatus !== "active" || callToken) return;

    let isMounted = true;

    const fetchToken = async () => {
      setError(null);
      try {
        const response = await TypeTransfer["Call"].otherAPIs?.createLiveKitToken({ roomName });
        if (!isMounted) return;

        if (response?.payload) {
          setCallToken({
            token: response.payload.token,
            serverUrl: response.payload.url || process.env.NEXT_PUBLIC_LIVEKIT_URL || "",
          });
        }
      } catch (err) {
        if (!isMounted) return;
        setError(err instanceof Error ? err.message : t("message:call.cannot-start"));
      }
    };

    fetchToken();

    return () => {
      isMounted = false;
    };
  }, [callStatus, callToken, roomName, t]);

  useEffect(() => {
    if (!socket || !isConnected) return;

    socket.emit("joinRoom", { conversationId: roomName });

    if (role === "caller" && !hasStartedOutgoingCallRef.current) {
      hasStartedOutgoingCallRef.current = true;
      socket.emit("call:start", {
        conversationUuid: roomName,
        roomName,
        callType,
        callerUuid: authProvider.getUserUuid(),
        callerName: authProvider.getUsername() || t("message:call.unknown-user"),
        conversationTitle: displayName,
      });
    }

    const handleCallAccepted = () => {
      setCallStatus("active");
    };

    const closeCall = (data: { endedByUuid?: string; declinedByUuid?: string; isGroupCall?: boolean }) => {
      if (data.isGroupCall) return;
      const actorUuid = data.endedByUuid || data.declinedByUuid;
      if (actorUuid === authProvider.getUserUuid()) {
        return;
      }

      hasLeftCallRef.current = true;
      setCallStatus("ended");
      closeCallWindow();
    };

    const handleRemoteCallEnded = (data: { endedByUuid?: string }) => {
      if (data.endedByUuid === authProvider.getUserUuid()) {
        return;
      }

      hasLeftCallRef.current = true;
      setCallStatus("ended");
      closeCallWindow();
    };

    socket.on("call:accepted", handleCallAccepted);
    socket.on("call:declined", closeCall);
    socket.on("call:missed", closeCall);
    socket.on("call:ended", handleRemoteCallEnded);

    return () => {
      socket.emit("leaveRoom", { conversationId: roomName });
      socket.off("call:accepted", handleCallAccepted);
      socket.off("call:declined", closeCall);
      socket.off("call:missed", closeCall);
      socket.off("call:ended", handleRemoteCallEnded);
    };
  }, [callType, closeCallWindow, displayName, isConnected, role, roomName, socket, t]);

  useEffect(() => {
    if (role !== "caller" || isGroupCall || callStatus !== "ringing") return;

    const timeout = window.setTimeout(() => {
      hasLeftCallRef.current = true;
      setCallStatus("ended");
      closeCallWindow();
    }, 31000);

    return () => window.clearTimeout(timeout);
  }, [callStatus, closeCallWindow, isGroupCall, role]);

  useEffect(() => {
    if (callStatus !== "active" || !callToken) return;

    const interval = setInterval(() => {
      setDurationSeconds((current) => current + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [callStatus, callToken]);

  const formatDuration = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes.toString().padStart(2, "0")}:${remainingSeconds.toString().padStart(2, "0")}`;
  };

  const statusText = useMemo(() => {
    if (callStatus === "ringing") return t("message:call.ringing");
    if (callStatus === "active" && !callToken) return t("message:call.connecting");
    if (callStatus === "active") return formatDuration(durationSeconds);
    return t("message:call.ended");
  }, [callStatus, callToken, durationSeconds, t]);

  if (error) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-5 bg-zinc-950 px-6 text-center text-white">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500/15 text-red-300">
          <PhoneOff className="h-7 w-7" />
        </div>
        <div>
          <h1 className="text-lg font-semibold">{t("message:call.cannot-start")}</h1>
          <p className="mt-2 max-w-md text-sm text-zinc-400">{error}</p>
        </div>
        <Button onClick={leaveCall} className="bg-white text-zinc-950 hover:bg-zinc-200">
          <PhoneOff className="h-4 w-4" />
          {t("message:call.end")}
        </Button>
      </div>
    );
  }

  return (
    <main className="relative h-[100dvh] min-h-[32rem] overflow-hidden bg-zinc-950 text-white">
      {!isVideoCall && (
        <div className="absolute inset-0">
          <Image
            src={avatarUrl}
            alt=""
            fill
            priority
            sizes="100vw"
            className="scale-110 object-cover opacity-25 blur-3xl"
          />
          <div className="absolute inset-0 bg-zinc-950/70" />
        </div>
      )}

      <header className="absolute inset-x-0 top-0 z-30 flex items-center px-4 py-4 sm:px-6 sm:py-5">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 backdrop-blur-md">
            {isVideoCall ? <Video className="h-5 w-5" /> : <Phone className="h-5 w-5" />}
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{displayName}</p>
            <p className="text-xs text-white/60">
              {isVideoCall ? t("message:call.video-call") : t("message:call.voice-call")}
            </p>
          </div>
        </div>
      </header>

      {(!isVideoCall || !callToken) && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center px-6 pb-28 text-center sm:pb-32">
          <div className="relative h-36 w-36 overflow-hidden rounded-full bg-zinc-800 shadow-2xl ring-4 ring-white/10 sm:h-44 sm:w-44">
            <Image src={avatarUrl} alt={displayName} fill priority sizes="176px" className="object-cover" />
          </div>
          <h1 className="mt-6 max-w-[min(24rem,90vw)] truncate text-2xl font-semibold sm:text-3xl">{displayName}</h1>
          <p className="mt-3 flex min-h-6 items-center justify-center gap-2 text-sm text-white/65">
            {(callStatus === "ringing" || (callStatus === "active" && !callToken)) && (
              <Loader2 className="h-4 w-4 animate-spin" />
            )}
            {statusText}
          </p>
        </div>
      )}

      {callToken ? (
        <LiveKitRoom
          audio
          video={isVideoCall}
          token={callToken.token}
          serverUrl={callToken.serverUrl}
          data-lk-theme="default"
          className="absolute inset-0"
          onDisconnected={leaveCall}
        >
          <ConnectedCallControls leaveCall={leaveCall} isVideoCall={isVideoCall} />
        </LiveKitRoom>
      ) : (
        <div className="absolute inset-x-0 bottom-0 z-20 flex justify-center px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:pb-8">
          <div className="flex min-h-24 items-start justify-center gap-4 rounded-lg border border-white/10 bg-zinc-900/80 px-5 py-4 shadow-2xl backdrop-blur-xl sm:gap-7 sm:px-7">
            <div className="flex w-14 flex-col items-center gap-2">
              <button disabled className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white/40 sm:h-14 sm:w-14">
                <Mic className="h-5 w-5 sm:h-6 sm:w-6" />
              </button>
              <span className="text-[11px] text-white/45">{t("message:call.microphone")}</span>
            </div>
            {isVideoCall && (
              <div className="flex w-14 flex-col items-center gap-2">
                <button disabled className="flex h-12 w-12 items-center justify-center rounded-full bg-white/10 text-white/40 sm:h-14 sm:w-14">
                  <Video className="h-5 w-5 sm:h-6 sm:w-6" />
                </button>
                <span className="text-[11px] text-white/45">{t("message:call.camera")}</span>
              </div>
            )}
            <div className="flex w-14 flex-col items-center gap-2">
              <button
                onClick={leaveCall}
                aria-label={t("message:call.end")}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500 text-white shadow-lg transition hover:bg-red-600 sm:h-14 sm:w-14"
              >
                <PhoneOff className="h-5 w-5 sm:h-6 sm:w-6" />
              </button>
              <span className="text-[11px] text-white/75">{t("message:call.end")}</span>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
