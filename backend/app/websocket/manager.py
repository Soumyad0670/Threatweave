"""
WebSocket Manager - Real-time Alerts & Logs
"""

from fastapi import WebSocket
from typing import Dict, List
import logging

logger = logging.getLogger(__name__)


class WebSocketManager:
    """Manager for WebSocket connections"""

    def __init__(self):
        self.active_connections: List[WebSocket] = []
        self.connection_data: Dict[WebSocket, dict] = {}

    async def connect(self, websocket: WebSocket):
        """Accept a new WebSocket connection"""
        await websocket.accept()
        self.active_connections.append(websocket)
        self.connection_data[websocket] = {"user_id": None}
        logger.info(f"WebSocket connected. Total: {len(self.active_connections)}")

    def disconnect(self, websocket: WebSocket):
        """Remove a WebSocket connection"""
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
            self.connection_data.pop(websocket, None)
        logger.info(f"WebSocket disconnected. Total: {len(self.active_connections)}")

    async def broadcast(self, message: dict):
        """Broadcast message to all connected clients"""
        stale = []
        for connection in list(self.active_connections):
            try:
                await connection.send_json(message)
            except Exception as e:
                logger.error(f"Error broadcasting to client: {e}")
                stale.append(connection)
        for conn in stale:
            self.disconnect(conn)

    async def broadcast_alert(self, alert: dict):
        """Broadcast an alert to all connected clients"""
        await self.broadcast({"type": "alert", "data": alert})

    async def broadcast_log(self, log: dict):
        """Broadcast an ingested log to all connected clients"""
        await self.broadcast({"type": "log", "data": log})

    async def send_personal_message(self, message: str, websocket: WebSocket):
        """Send message to specific client"""
        try:
            await websocket.send_text(message)
        except Exception as e:
            logger.error(f"Error sending personal message: {e}")

    async def send_personal_json(self, data: dict, websocket: WebSocket):
        """Send JSON message to specific client"""
        try:
            await websocket.send_json(data)
        except Exception as e:
            logger.error(f"Error sending personal JSON: {e}")


# Global manager instance
manager = WebSocketManager()
