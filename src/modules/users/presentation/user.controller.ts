import { Request, Response } from "express";
import { currentUser, toUploadedFile } from "../../../shared/http/request";
import { sendPage } from "../../../shared/http/respond";
import { UserService } from "../application/user.service";
import { UserFilter } from "../domain/user";

export class UserController {
  constructor(private readonly users: UserService) {}

  getMe = async (req: Request, res: Response) => {
    res.json({ data: await this.users.getProfile(currentUser(req).id) });
  };

  updateMe = async (req: Request, res: Response) => {
    const avatar = req.file ? toUploadedFile(req.file) : undefined;
    res.json({ data: await this.users.updateProfile(currentUser(req).id, req.body, avatar) });
  };

  list = async (req: Request, res: Response) => {
    const { page, limit, ...filter } = req.query as unknown as UserFilter & { page: number; limit: number };
    sendPage(res, await this.users.list(filter, { page: Number(page), limit: Number(limit) }));
  };

  getById = async (req: Request, res: Response) => {
    res.json({ data: await this.users.getSummary(Number(req.params.userId)) });
  };

  createStaff = async (req: Request, res: Response) => {
    const avatar = req.file ? toUploadedFile(req.file) : undefined;
    const staff = await this.users.createStaff(req.body, avatar);
    res.status(201).location(`${req.baseUrl}/users/${staff.id}`).json({ data: staff });
  };

  updateOrderAlerts = async (req: Request, res: Response) => {
    res.json({ data: await this.users.updateOrderAlerts(Number(req.params.userId), req.body.enabled) });
  };

  updateRole = async (req: Request, res: Response) => {
    res.json({ data: await this.users.updateRole(currentUser(req), Number(req.params.userId), req.body.role) });
  };

  updateStatus = async (req: Request, res: Response) => {
    res.json({ data: await this.users.updateStatus(currentUser(req), Number(req.params.userId), req.body.status) });
  };
}
