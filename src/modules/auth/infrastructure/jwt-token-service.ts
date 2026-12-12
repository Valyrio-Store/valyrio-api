import jwt, { SignOptions } from "jsonwebtoken";
import { AccessTokenPayload, TokenService } from "../application/ports";

export class JwtTokenService implements TokenService {
  constructor(
    private readonly secret: string,
    private readonly expiresIn: string,
  ) {}

  sign(payload: { userId: number; roleId: number }): string {
    return jwt.sign(payload, this.secret, {
      algorithm: "HS256",
      expiresIn: this.expiresIn as SignOptions["expiresIn"],
    });
  }

  verify(token: string): AccessTokenPayload {
    const decoded = jwt.verify(token, this.secret, { algorithms: ["HS256"] });
    if (typeof decoded === "string" || typeof decoded.userId !== "number" || !decoded.iat) {
      throw new Error("Malformed token payload");
    }
    return { userId: decoded.userId, roleId: Number(decoded.roleId), issuedAt: decoded.iat * 1000 };
  }
}
