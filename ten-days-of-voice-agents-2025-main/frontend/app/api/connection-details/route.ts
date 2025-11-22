import { NextResponse } from 'next/server';
import {
  AccessToken,
  type AccessTokenOptions,
  type VideoGrant,
} from 'livekit-server-sdk';
import { RoomConfiguration } from '@livekit/protocol';

export async function POST(req: Request) {
  const body = await req.json();

  const agentName =
    body?.room_config?.agents?.[0]?.agent_name || "voice-assistant";

  const roomName = `room_${Math.floor(Math.random() * 9999)}`;
  const identity = `user_${Math.floor(Math.random() * 9999)}`;

  const token = new AccessToken(
    process.env.LIVEKIT_API_KEY!,
    process.env.LIVEKIT_API_SECRET!,
    {
      identity,
      name: "user",
      ttl: "15m",
    }
  );

  const grant: VideoGrant = {
    room: roomName,
    roomJoin: true,
    canPublish: true,
    canPublishData: true,
    canSubscribe: true,
  };

  token.addGrant(grant);

  token.roomConfig = new RoomConfiguration({
    agents: [{ agentName }],
  });

  return NextResponse.json({
    serverUrl: process.env.LIVEKIT_URL!,
    roomName,
    participantName: "user",
    participantToken: await token.toJwt(),
  });
}
