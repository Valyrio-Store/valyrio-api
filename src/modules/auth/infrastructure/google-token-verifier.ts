import { OAuth2Client } from "google-auth-library";
import { GoogleIdentity, GoogleTokenVerifier } from "../application/ports";

export class GoogleAuthTokenVerifier implements GoogleTokenVerifier {
  private readonly client: OAuth2Client;

  constructor(private readonly clientId: string) {
    this.client = new OAuth2Client(clientId);
  }

  async verify(idToken: string): Promise<GoogleIdentity> {
    const ticket = await this.client.verifyIdToken({ idToken, audience: this.clientId });
    const payload = ticket.getPayload();
    if (!payload?.email || !payload.email_verified) throw new Error("Google account has no verified email");
    return {
      email: payload.email.toLowerCase(),
      firstName: payload.given_name,
      lastName: payload.family_name,
      pictureUrl: payload.picture,
    };
  }
}
