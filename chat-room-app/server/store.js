// 存储所有房间
exports.rooms = new Map();

// 生成唯一ID
exports.generateId = () => {
    return Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
};

// 存储所有连接的用户
exports.users = new Map(); // username -> WebSocket
