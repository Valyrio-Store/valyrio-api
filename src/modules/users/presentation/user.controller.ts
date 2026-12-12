import { Request, Response } from "express";
import { currentUser, toUploadedFile } from "../../../shared/http/request";
import { UserService } from "../application/user.service";

export class UserController {
  constructor(private readonly users: UserService) {}

  list = async (_req: Request, res: Response) => {
    res.json({ data: await this.users.list() });
  };

  getById = async (req: Request, res: Response) => {
    res.json({ data: await this.users.getProfile(currentUser(req), Number(req.params.userId)) });
  };

  update = async (req: Request, res: Response) => {
    const avatar = req.file ? toUploadedFile(req.file) : undefined;
    const profile = await this.users.updateProfile(currentUser(req), Number(req.params.userId), req.body, avatar);
    res.json({ data: profile });
  };

  updateStatus = async (req: Request, res: Response) => {
    const profile = await this.users.updateStatus(currentUser(req), Number(req.params.userId), req.body.status);
    res.json({ data: profile });
  };
}
