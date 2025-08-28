export default async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ message: '方法不允许' });
    }

    const { username } = req.body;

    if (!username || typeof username !== 'string' || username.trim() === '') {
        return res.status(400).json({ message: '请输入有效的用户名' });
    }

    // 在实际应用中，这里应该检查用户名是否已存在
    // 为了简化示例，我们直接返回成功

    res.status(200).json({
        success: true,
        message: '登录成功',
        username
    });
}
