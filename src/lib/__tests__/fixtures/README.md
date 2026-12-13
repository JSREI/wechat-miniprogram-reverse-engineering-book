# 测试向量说明

`enc.wxapkg` / `plain.wxapkg` 由 Go 参考实现按社区公开的小程序加解密算法生成，
用于验证本仓库 TypeScript 实现（`src/lib/wxapkg-crypto.ts`）的正确性。

- AppID（解密密钥）：`wx7a3f9c2d84e15b06`
- 明文：一个包含 3 个文件、共 1500 字节的合法 wxapkg
- 加密：PBKDF2-HMAC-SHA1("saltiest") → AES-CBC(IV="the iv: 16 bytes", 前 1024 字节)
  + XOR(0x30, 剩余字节)，头部 6 字节随机噪声

生成脚本（Go）：

```go
dk := pbkdf2.Key([]byte(wxid), []byte("saltiest"), 1000, 32, sha1.New)
block, _ := aes.NewCipher(dk)
// 前 1024 字节加密，头部 6 字节噪声，其余按 AppID 倒数第二字符 XOR
```

一致性由 `src/lib/__tests__/golden.test.ts` 保证。更新算法时务必先跑通该测试。
