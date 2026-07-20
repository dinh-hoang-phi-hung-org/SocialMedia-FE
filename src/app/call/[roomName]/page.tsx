"use client";

import "@livekit/components-styles";

import {
  LiveKitRoom,
  ParticipantTile,
  RoomAudioRenderer,
  TrackToggle,
  useTracks,
} from "@livekit/components-react";
import { Loader2, Mic, Phone, PhoneOff, Video } from "lucide-react";
import { Track } from "livekit-client";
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
  const cameraTracks = useTracks([{ source: Track.Source.Camera, withPlaceholder: true }], {
    onlySubscribed: false,
  });

  return (
    <>
      <RoomAudioRenderer />

      {isVideoCall && cameraTracks.length > 0 && (
        <div className="relative z-10 grid w-full max-w-4xl grid-cols-1 gap-3 px-2 md:grid-cols-2">
          {cameraTracks.slice(0, 4).map((trackRef) => (
            <div key={trackRef.participant.identity} className="aspect-video overflow-hidden rounded-lg bg-black/40">
              <ParticipantTile trackRef={trackRef} className="h-full w-full [&_video]:h-full [&_video]:w-full [&_video]:object-cover" />
            </div>
          ))}
        </div>
      )}

      <div className="relative z-10 flex w-full max-w-xs items-center justify-center gap-8">
        <TrackToggle
          source={Track.Source.Microphone}
          showIcon={false}
          initialState
          className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition hover:bg-white/20 data-[lk-enabled=false]:bg-white/5 data-[lk-enabled=false]:text-white/50"
        >
          <Mic className="h-6 w-6" />
        </TrackToggle>
        <button
          onClick={leaveCall}
          className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500 text-white shadow-lg transition hover:bg-red-600"
        >
          <PhoneOff className="h-7 w-7" />
        </button>
        {isVideoCall && (
          <TrackToggle
            source={Track.Source.Camera}
            showIcon={false}
            initialState
            className="flex h-14 w-14 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition hover:bg-white/20 data-[lk-enabled=false]:bg-white/5 data-[lk-enabled=false]:text-white/50"
          >
            <Video className="h-6 w-6" />
          </TrackToggle>
        )}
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
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 px-4 text-white">
        <p className="text-sm text-red-200">{error}</p>
        <Button onClick={leaveCall} variant="outline" className="border-white/30 bg-white/10 text-white">
          <PhoneOff className="h-4 w-4" />
          {t("message:call.end")}
        </Button>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-between overflow-hidden bg-zinc-950 px-6 py-10 text-white">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,#52525b_0%,#18181b_42%,#09090b_100%)]" />

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-5 text-center">
        <div className="flex h-32 w-32 items-center justify-center rounded-full bg-zinc-800 shadow-2xl ring-1 ring-white/10">
          <Phone className="h-14 w-14 text-white" />
        </div>
        <div>
          <h1 className="max-w-xs truncate text-2xl font-semibold">{displayName}</h1>
          <p className="mt-2 flex items-center justify-center gap-2 text-sm text-zinc-300">
            {callStatus === "connecting" && <Loader2 className="h-4 w-4 animate-spin" />}
            {statusText}
          </p>
        </div>
      </div>

      {callToken ? (
        <LiveKitRoom
          audio
          video={isVideoCall}
          token={callToken.token}
          serverUrl={callToken.serverUrl}
          data-lk-theme="default"
          className="contents"
          onDisconnected={leaveCall}
        >
          <ConnectedCallControls leaveCall={leaveCall} isVideoCall={isVideoCall} />
        </LiveKitRoom>
      ) : (
        <div className="relative z-10 flex w-full max-w-xs items-center justify-center gap-8">
          <button className="flex h-14 w-14 items-center justify-center rounded-full bg-white/5 text-white/40 backdrop-blur">
            <Mic className="h-6 w-6" />
          </button>
          <button
            onClick={leaveCall}
            className="flex h-16 w-16 items-center justify-center rounded-full bg-red-500 text-white shadow-lg transition hover:bg-red-600"
          >
            <PhoneOff className="h-7 w-7" />
          </button>
          {isVideoCall && (
            <button className="flex h-14 w-14 items-center justify-center rounded-full bg-white/5 text-white/40 backdrop-blur">
              <Video className="h-6 w-6" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
