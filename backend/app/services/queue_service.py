"""Realtime Queue Engine and WebSocket Connection Manager for Smart TV Displays."""

import asyncio
import json
import logging
from typing import Any, Dict, List, Optional
from fastapi import WebSocket
import redis.asyncio as aioredis
from app.core.config import settings

logger = logging.getLogger(__name__)


class QueueConnectionManager:
    """
    Manages active WebSocket connections to Smart TV displays and workstation clients.
    Supports hybrid broadcasting: in-memory direct delivery with Redis Pub/Sub integration.
    """

    def __init__(self) -> None:
        self.active_connections: List[WebSocket] = []
        self.redis_client: Optional[aioredis.Redis] = None
        self._redis_available: bool = False
        self._listener_task: Optional[asyncio.Task] = None
        self.channel_name = "queue:poli-ibunda"

    async def init_redis(self) -> None:
        """Attempts connection to Redis for cross-worker Pub/Sub."""
        try:
            r = aioredis.from_url(settings.REDIS_URL, decode_responses=True)
            await asyncio.wait_for(r.ping(), timeout=2.0)
            self.redis_client = r
            self._redis_available = True
            logger.info("Redis Pub/Sub connected successfully on %s", settings.REDIS_URL)

            # Start background subscriber listener
            self._listener_task = asyncio.create_task(self._redis_subscriber_loop())
        except Exception as exc:
            self._redis_available = False
            self.redis_client = None
            logger.info(
                "Redis unavailable (%s). Using In-Memory WebSocket broadcast queue.", exc
            )

    async def _redis_subscriber_loop(self) -> None:
        """Listens for Redis channel broadcasts and relays to local WebSockets."""
        if not self.redis_client:
            return
        pubsub = self.redis_client.pubsub()
        await pubsub.subscribe(self.channel_name)
        try:
            async for message in pubsub.listen():
                if message and message["type"] == "message":
                    data_str = message["data"]
                    try:
                        data = json.loads(data_str)
                        await self._send_to_local_clients(data)
                    except Exception as err:
                        logger.error("Error decoding Redis message: %s", err)
        except asyncio.CancelledError:
            pass
        except Exception as exc:
            logger.warning("Redis subscriber loop encountered error: %s", exc)
        finally:
            await pubsub.unsubscribe(self.channel_name)
            await pubsub.aclose()

    async def connect(self, websocket: WebSocket) -> None:
        """Accepts and registers a new WebSocket client connection."""
        await websocket.accept()
        self.active_connections.append(websocket)
        logger.info(
            "WebSocket client connected. Total active clients: %d",
            len(self.active_connections),
        )

    def disconnect(self, websocket: WebSocket) -> None:
        """Removes a disconnected WebSocket client."""
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
            logger.info(
                "WebSocket client disconnected. Remaining active clients: %d",
                len(self.active_connections),
            )

    async def _send_to_local_clients(self, message: Dict[str, Any]) -> None:
        """Sends JSON string payload to all active local WebSocket clients."""
        payload_str = json.dumps(message)
        dead_connections: List[WebSocket] = []

        for conn in list(self.active_connections):
            try:
                await conn.send_text(payload_str)
            except Exception:
                dead_connections.append(conn)

        for conn in dead_connections:
            self.disconnect(conn)

    async def broadcast(self, message: Dict[str, Any]) -> None:
        """
        Dispatches queue event to all clients.
        Delivers immediately via in-memory WebSockets and publishes to Redis if available.
        """
        # 1. Deliver to local connected WebSockets
        await self._send_to_local_clients(message)

        # 2. Publish to Redis if connected
        if self._redis_available and self.redis_client:
            try:
                await self.redis_client.publish(self.channel_name, json.dumps(message))
            except Exception as exc:
                logger.warning("Failed to publish event to Redis: %s", exc)

    async def close(self) -> None:
        """Cleans up background listener and Redis connection."""
        if self._listener_task and not self._listener_task.done():
            self._listener_task.cancel()
        if self.redis_client:
            await self.redis_client.aclose()


queue_manager = QueueConnectionManager()
