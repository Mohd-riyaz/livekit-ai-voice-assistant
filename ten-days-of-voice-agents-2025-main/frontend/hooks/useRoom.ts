import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Room, RoomEvent, TokenSource } from "livekit-client";
import { AppConfig } from "@/app-config";
import { toastAlert } from "@/components/livekit/alert-toast";

export function useRoom(appConfig: AppConfig) {
  const aborted = useRef(false);
  const room = useMemo(() => new Room(), []);
  const [isSessionActive, setIsSessionActive] = useState(false);

  // Room event handlers
  useEffect(() => {
    const onDisconnected = () => setIsSessionActive(false);

    const onMediaDevicesError = (error: any) => {
      toastAlert({
        title: "Media Device Error",
        description: `${error.name}: ${error.message}`,
      });
    };

    room.on(RoomEvent.Disconnected, onDisconnected);
    room.on(RoomEvent.MediaDevicesError, onMediaDevicesError);

    return () => {
      room.off(RoomEvent.Disconnected, onDisconnected);
      room.off(RoomEvent.MediaDevicesError, onMediaDevicesError);
    };
  }, [room]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      aborted.current = true;
      room.disconnect();
    };
  }, [room]);

  // ---- Token Fetcher ----
  const tokenSource = useMemo(
    () =>
      TokenSource.custom(async () => {
        const url = new URL(
          process.env.NEXT_PUBLIC_CONN_DETAILS_ENDPOINT ??
            "/api/connection-details",
          window.location.origin
        );

        const res = await fetch(url.toString(), {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            room_config: {
              agents: [{ agent_name: "voice-assistant" }],
            },
          }),
        });

        return res.json();
      }),
    []
  );

  // ---- Start Session ----
  const startSession = useCallback(() => {
    console.log("🟢 Starting session...");
    setIsSessionActive(true);

    if (room.state === "disconnected") {
      Promise.all([
        room.localParticipant.setMicrophoneEnabled(true, undefined, {
          preConnectBuffer: true,
        }),

        tokenSource
          .fetch({ agentName: "voice-assistant" })
          .then((conn) => {
            console.log("🔗 Connecting to Room:", conn);
            return room.connect(conn.serverUrl, conn.participantToken);
          }),
      ]).catch((err) => {
        if (aborted.current) return;

        toastAlert({
          title: "Connection Error",
          description: err.message,
        });
      });
    }
  }, [room, tokenSource]);

  const endSession = useCallback(() => {
    setIsSessionActive(false);
    room.disconnect();
  }, [room]);

  return { room, isSessionActive, startSession, endSession };
}
