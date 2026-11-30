import { generateKeyPairSync } from 'node:crypto'
import { writeFileSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const privateKeyPath = resolve(__dirname, '.private-key.pem')
const publicKeyTsPath = resolve(__dirname, '../src/core/publicKey.ts')

if (existsSync(privateKeyPath) && !process.argv.includes('--force')) {
  console.log('私钥已存在：scripts/.private-key.pem（如需重置请加 --force）')
  process.exit(0)
}

const { privateKey, publicKey } = generateKeyPairSync('ec', {
  namedCurve: 'prime256v1',
})

const privatePem = privateKey.export({ type: 'pkcs8', format: 'pem' })
const publicJwk = publicKey.export({ format: 'jwk' })

writeFileSync(privateKeyPath, privatePem, { mode: 0o600 })
writeFileSync(
  publicKeyTsPath,
  `// 由 scripts/generate-keys.mjs 自动生成，仅包含用于浏览器离线验签的 ECDSA P-256 公钥
export const LICENSE_PUBLIC_JWK: JsonWebKey = ${JSON.stringify(publicJwk, null, 2)} as const
`,
)

console.log('已生成 ECDSA P-256 密钥对：')
console.log('  私钥（请妥善保管，切勿上传）:', privateKeyPath)
console.log('  公钥（已写入前端源码）:', publicKeyTsPath)
