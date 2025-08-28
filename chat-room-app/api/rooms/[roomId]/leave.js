import { rooms } from '../../../server/store';

export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ message: '方法不允许' });
    }

    const { roomId } = req.query;
    const { username } = req.body;

    if (!roomId || !username) {
        return res.status(400).json({ message: '房间ID和用户名都是必需的' });
    }

    const room = rooms.get(roomId);
    if (!room) {
        return res.status(404).json({ message: '房间不存在' });
    }

    // 检查用户是否在房间中
    if (!room.users.has(username)) {
        return res.status(400).json({ message: '用户不在此房间中' });
    }

    // 从房间中移除用户
    room.users.delete(username);

    // 如果房间为空，删除房间
    if (room.users.size === 0) {
        rooms.delete(roomId);
        // 广播房间列表更新
        broadcastRoomsUpdate();
    } else {
        // 通知房间内的所有用户有用户离开
        broadcastRoomUsersUpdate(roomId);
        
        // 广播用户离开通知
        broadcastToRoom(roomId, {
            type: 'USER_LEFT',
            roomId,
            user: username
        });
    }

    res.status(200).json({ success: true, message: '已成功离开房间' });
}

// 广播房间列表更新
function broadcastRoomsUpdate() {
    const { wss } = require('../../../server/wss');
    if (!wss) return;
    
    const roomsList = Array.from(rooms.values()).map(room => ({
        id: room.id,
        name: room.name,
        description: room.description,
        creator: room.creator,
        userCount: room.users.size
    }));
    
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify({
                type: 'ROOMS_UPDATE',
                rooms: roomsList
            }));
        }
    });
}

// 广播房间用户更新
function broadcastRoomUsersUpdate(roomId) {
    const room = rooms.get(roomId);
    if (!room) return;
    
    const { wss } = require('../../../server/wss');
    if (!wss) return;
    
    const users = Array.from(room.users.values());
    
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN && client.roomId === roomId) {
            client.send(JSON.stringify({
                type: 'ROOM_USERS_UPDATE',
                roomId,
                users
            }));
        }
    });
}

// 向房间内所有用户广播消息
function broadcastToRoom(roomId, message) {
    const { wss } = require('../../../server/wss');
    if (!wss) return;
    
    wss.clients.forEach(client => {
        if (client.readyState === WebSocket.OPEN && client.roomId === roomId) {
            client.send(JSON.stringify(message));
        }
    });
}
