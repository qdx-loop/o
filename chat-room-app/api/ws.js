const { initWebSocketServer } = require('../server/wss');

// 存储HTTP服务器实例
let server;

// 初始化WebSocket服务器
function getWebSocketServer() {
    if (!server) {
        // 创建一个简单的HTTP服务器
        server = require('http').createServer((req, res) => {
            res.writeHead(200);
            res.end('WebSocket server is running');
        });
        
        // 初始化WebSocket服务器
        initWebSocketServer(server);
    }
    
    return server;
}

// Vercel兼容的WebSocket处理
module.exports = async (req, res) => {
    // 如果不是WebSocket请求，返回400
    if (!req.headers.upgrade) {
        return res.status(400).json({ message: '需要WebSocket升级' });
    }
    
    // 获取或创建服务器
    const wsServer = getWebSocketServer();
    
    // 处理升级请求
    wsServer.handleUpgrade(req, req.socket, Buffer.alloc(0), (ws) => {
        wsServer.emit('connection', ws, req);
    });
};

// 导出服务器以支持Vercel的Node.js服务器less函数
module.exports.config = {
    api: {
        bodyParser: false,
        externalResolver: true,
    },
};
