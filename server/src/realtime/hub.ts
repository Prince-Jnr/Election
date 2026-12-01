import type { WebSocket } from "ws";

/**
 * Realtime hub (section 21). WebSocket push + polling fallback.
 * Public channels carry only approved information; all clients
 * re-fetch authoritative data after reconnecting.
 */
type Channel = string;

interface Subscriber {
  ws: WebSocket;
  userId: string | null;
  channels: Set<Channel>;
  isPublic: boolean;
}

class RealtimeHub {
  private subscribers = new Set<Subscriber>();

  add(ws: WebSocket, userId: string | null): Subscriber {
    const sub: Subscriber = { ws, userId, channels: new Set(["system"]), isPublic: userId === null };
    if (!sub.isPublic) sub.channels.add(`user:${userId}`);
    this.subscribers.add(sub);
    return sub;
  }

  remove(sub: Subscriber): void {
    this.subscribers.delete(sub);
  }

  subscribe(sub: Subscriber, channel: Channel): void {
    // public subscribers can only join public channels
    if (sub.isPublic && !channel.startsWith("public")) return;
    sub.channels.add(channel);
  }

  unsubscribe(sub: Subscriber, channel: Channel): void {
    sub.channels.delete(channel);
  }

  broadcast(channel: Channel, event: { type: string; data: unknown; at: string }): void {
    const msg = JSON.stringify(event);
    for (const sub of this.subscribers) {
      if (!sub.channels.has(channel) && !sub.channels.has("*")) continue;
      if (sub.isPublic && !channel.startsWith("public")) continue;
      if (sub.ws.readyState === sub.ws.OPEN) {
        try {
          sub.ws.send(msg);
        } catch {
          /* ignore broken sockets */
        }
      }
    }
  }

  count(): number {
    return this.subscribers.size;
  }
}

export const hub = new RealtimeHub();
