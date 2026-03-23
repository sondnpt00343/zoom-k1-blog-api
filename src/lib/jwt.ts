import jwt from 'jsonwebtoken'

const JWT_SECRET = process.env.JWT_SECRET ?? ''

export function signAccessToken(userId: string): string {
  if (!JWT_SECRET) throw new Error('JWT_SECRET is required')
  return jwt.sign({ sub: userId }, JWT_SECRET, { expiresIn: '7d' })
}

export function verifyAccessToken(token: string): { sub: string } {
  if (!JWT_SECRET) throw new Error('JWT_SECRET is required')
  const payload = jwt.verify(token, JWT_SECRET) as { sub: string }
  return payload
}
