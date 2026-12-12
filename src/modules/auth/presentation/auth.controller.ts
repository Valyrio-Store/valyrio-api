import { Request, Response } from "express";
import { AuthService } from "../application/auth.service";

export class AuthController {
  constructor(private readonly auth: AuthService) {}

  register = async (req: Request, res: Response) => {
    res.status(201).json({ data: await this.auth.register(req.body) });
  };

  login = async (req: Request, res: Response) => {
    res.json({ data: await this.auth.login(req.body.email, req.body.password) });
  };

  loginWithGoogle = async (req: Request, res: Response) => {
    res.json({ data: await this.auth.loginWithGoogle(req.body.idToken) });
  };

  forgotPassword = async (req: Request, res: Response) => {
    await this.auth.requestPasswordReset(req.body.email);
    res.status(202).json({ data: { message: "If the email is registered, a reset link was sent" } });
  };

  resetPassword = async (req: Request, res: Response) => {
    await this.auth.resetPassword(req.body.token, req.body.newPassword);
    res.status(204).send();
  };
}
