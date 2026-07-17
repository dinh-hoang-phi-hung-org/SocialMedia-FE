"use client";

import "@livekit/components-styles";

import { LiveKitRoom, VideoConference } from "@livekit/components-react";
import { Loader2, PhoneOff } from "lucide-react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { TypeTransfer } from "@/shared/constants/type-transfer";
import { Button } from "@/shared/components/ui/button";
import { useSocket } from "@/shared/hooks/use-socket";
import { authProvider } from "@/shared/utils/middleware/auth-provider";

type CallTokenState = {
  token: string;
  serverUrl: string;
};

export default function CallPage() {
  const params = useParams<{ roomName: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [callToken, setCallToken] = useState<CallTokenState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { socket, isConnected } = useSocket();

  const roomName = useMemo(() => decodeURIComponent(params.roomName), [params.roomName]);
  const isVideoCall = searchParams.get("mode") !== "voice";

  const leaveCall = () => {
    if (socket && isConnected) {
      socket.emit("call:end", {
        conversationUuid: roomName,
        roomName,
        endedByUuid: authProvider.getUserUuid(),
        endedByName: authProvider.getUsername() || "Unknown User",
      });
    }
    router.back();
  };

  useEffect(() => {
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
        setError(err instanceof Error ? err.message : "Cannot start call");
      }
    };

    fetchToken();

    return () => {
      isMounted = false;
    };
  }, [roomName]);

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-950 px-4 text-white">
        <p className="text-sm text-red-200">{error}</p>
        <Button onClick={leaveCall} variant="outline" className="border-white/30 bg-white/10 text-white">
          <PhoneOff className="h-4 w-4" />
          End
        </Button>
      </div>
    );
  }

  if (!callToken) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-950 text-white">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  }

  return (
    <LiveKitRoom
      audio
      video={isVideoCall}
      token={callToken.token}
      serverUrl={callToken.serverUrl}
      data-lk-theme="default"
      className="min-h-screen bg-slate-950"
      onDisconnected={leaveCall}
    >
      <VideoConference />
    </LiveKitRoom>
  );
}
