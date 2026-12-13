import { Request, Response } from "express";
import { currentUser, toUploadedFile } from "../../../shared/http/request";
import { ValidationError } from "../../../shared/domain/errors";
import { EmailAdminService } from "../application/email-admin.service";

export class EmailController {
  constructor(
    private readonly emails: EmailAdminService,
    /** The signed-in admin's address, where test emails go. */
    private readonly emailOf: (userId: number) => Promise<string | null>,
  ) {}

  list = async (_req: Request, res: Response) => {
    res.json({ data: await this.emails.list() });
  };

  get = async (req: Request, res: Response) => {
    res.json({ data: await this.emails.get(String(req.params.key)) });
  };

  update = async (req: Request, res: Response) => {
    res.json({ data: await this.emails.update(String(req.params.key), req.body) });
  };

  reset = async (req: Request, res: Response) => {
    res.json({ data: await this.emails.reset(String(req.params.key)) });
  };

  preview = async (req: Request, res: Response) => {
    res.json({ data: await this.emails.preview(String(req.params.key), req.body.copy) });
  };

  sendTest = async (req: Request, res: Response) => {
    const to = await this.emailOf(currentUser(req).id);
    if (!to) throw new ValidationError("Your account has no email address");
    await this.emails.sendTest(String(req.params.key), to, req.body.copy);
    res.json({ data: { sentTo: to } });
  };

  getBranding = async (_req: Request, res: Response) => {
    res.json({ data: await this.emails.getBranding() });
  };

  updateBranding = async (req: Request, res: Response) => {
    res.json({ data: await this.emails.updateBranding(req.body) });
  };

  uploadLogo = async (req: Request, res: Response) => {
    if (!req.file) throw new ValidationError("Attach the logo image in the `logo` field");
    res.json({ data: await this.emails.uploadLogo(toUploadedFile(req.file)) });
  };
}
