import { Request, Response } from "express";
import { SettingsService } from "../application/settings.service";

export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  get = async (_req: Request, res: Response) => {
    res.json({ data: await this.service.get() });
  };

  update = async (req: Request, res: Response) => {
    res.json({ data: await this.service.update(req.body) });
  };
}
