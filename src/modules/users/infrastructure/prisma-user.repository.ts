import { Prisma, PrismaClient } from "@prisma/client";
import { Page, PageRequest, skip } from "../../../shared/application/pagination";
import { Role } from "../../../shared/domain/roles";
import { PAID_STATUSES } from "../../orders/domain/order";
import {
  NewUser,
  ProfileChanges,
  UserAccount,
  UserFilter,
  UserProfile,
  UserStatus,
  UserSummary,
} from "../domain/user";
import { UserRepository } from "../domain/user.repository";

const DB_STATUS: Record<UserStatus, string> = { active: "Activo", inactive: "Inactivo" };
const toStatus = (value: string): UserStatus => (value === DB_STATUS.inactive ? "inactive" : "active");

const profileInclude = { role: true, profile: true } satisfies Prisma.UserInclude;
type UserWithProfile = Prisma.UserGetPayload<{ include: typeof profileInclude }>;

const toAccount = (user: Prisma.UserGetPayload<object>): UserAccount => ({
  id: user.id,
  email: user.email,
  passwordHash: user.passwordHash,
  roleId: user.roleId,
  status: toStatus(user.status),
  passwordChangedAt: user.passwordChangedAt,
});

const toProfile = (user: UserWithProfile): UserProfile => ({
  id: user.id,
  email: user.email,
  phone: user.phone,
  role: user.role.description,
  roleId: user.roleId,
  status: toStatus(user.status),
  lastLoginAt: user.lastLoginAt,
  firstName: user.profile?.firstName ?? null,
  lastName: user.profile?.lastName ?? null,
  address: user.profile?.address ?? null,
  avatarUrl: user.profile?.avatarUrl ?? null,
});

const summaryInclude = {
  ...profileInclude,
  orders: { where: { status: { in: PAID_STATUSES } }, select: { totalNio: true } },
} satisfies Prisma.UserInclude;

const toSummary = (user: Prisma.UserGetPayload<{ include: typeof summaryInclude }>): UserSummary => ({
  ...toProfile(user),
  orderCount: user.orders.length,
  totalSpentNio: user.orders.reduce((sum, order) => sum + order.totalNio.toNumber(), 0),
});

const ROLE_ID = { admin: Role.ADMIN, customer: Role.CUSTOMER, courier: Role.COURIER } as const;

const toWhere = (filter: UserFilter): Prisma.UserWhereInput => ({
  ...(filter.status ? { status: DB_STATUS[filter.status] } : {}),
  ...(filter.role ? { roleId: ROLE_ID[filter.role] } : {}),
  ...(filter.search
    ? {
        OR: [
          { email: { contains: filter.search, mode: "insensitive" } },
          { profile: { firstName: { contains: filter.search, mode: "insensitive" } } },
          { profile: { lastName: { contains: filter.search, mode: "insensitive" } } },
        ],
      }
    : {}),
});

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly db: PrismaClient) {}

  async findAccountById(id: number): Promise<UserAccount | null> {
    const user = await this.db.user.findUnique({ where: { id } });
    return user && toAccount(user);
  }

  async findAccountByEmail(email: string): Promise<UserAccount | null> {
    const user = await this.db.user.findUnique({ where: { email } });
    return user && toAccount(user);
  }

  async findAccountByResetToken(tokenHash: string, now: Date): Promise<UserAccount | null> {
    const user = await this.db.user.findFirst({
      where: { resetToken: tokenHash, resetTokenExpiry: { gt: now } },
    });
    return user && toAccount(user);
  }

  async create(user: NewUser): Promise<UserAccount> {
    const created = await this.db.user.create({
      data: {
        email: user.email,
        passwordHash: user.passwordHash,
        roleId: user.roleId,
        phone: user.phone || null,
        status: DB_STATUS.active,
        profile: {
          create: {
            firstName: user.firstName,
            lastName: user.lastName,
            address: user.address,
            avatarUrl: user.avatarUrl ?? null,
          },
        },
      },
    });
    return toAccount(created);
  }

  async setResetToken(id: number, tokenHash: string, expiresAt: Date): Promise<void> {
    await this.db.user.update({ where: { id }, data: { resetToken: tokenHash, resetTokenExpiry: expiresAt } });
  }

  async updatePassword(id: number, passwordHash: string, changedAt: Date): Promise<void> {
    await this.db.user.update({
      where: { id },
      data: { passwordHash, passwordChangedAt: changedAt, resetToken: null, resetTokenExpiry: null },
    });
  }

  async recordLogin(id: number, at: Date): Promise<void> {
    await this.db.user.update({ where: { id }, data: { lastLoginAt: at } });
  }

  async findProfile(id: number): Promise<UserProfile | null> {
    const user = await this.db.user.findUnique({ where: { id }, include: profileInclude });
    return user && toProfile(user);
  }

  async list(filter: UserFilter, page: PageRequest): Promise<Page<UserSummary>> {
    const where = toWhere(filter);
    const [users, total] = await Promise.all([
      this.db.user.findMany({
        where,
        include: summaryInclude,
        orderBy: { id: "asc" },
        skip: skip(page),
        take: page.limit,
      }),
      this.db.user.count({ where }),
    ]);
    return { items: users.map(toSummary), total, page: page.page, limit: page.limit };
  }

  async findSummary(id: number): Promise<UserSummary | null> {
    const user = await this.db.user.findUnique({ where: { id }, include: summaryInclude });
    return user && toSummary(user);
  }

  async isEmailTaken(email: string, exceptUserId?: number): Promise<boolean> {
    const count = await this.db.user.count({
      where: { email, ...(exceptUserId ? { NOT: { id: exceptUserId } } : {}) },
    });
    return count > 0;
  }

  async updateProfile(id: number, changes: ProfileChanges): Promise<UserProfile> {
    const { email, phone, ...profile } = changes;
    const hasProfileChanges = Object.values(profile).some((value) => value !== undefined);

    const user = await this.db.user.update({
      where: { id },
      data: {
        email,
        phone,
        ...(hasProfileChanges
          ? {
              profile: {
                upsert: {
                  update: profile,
                  create: {
                    firstName: profile.firstName ?? "",
                    lastName: profile.lastName ?? "",
                    address: profile.address ?? "",
                    avatarUrl: profile.avatarUrl ?? null,
                  },
                },
              },
            }
          : {}),
      },
      include: profileInclude,
    });
    return toProfile(user);
  }

  async updateOrderAlerts(id: number, enabled: boolean): Promise<UserProfile> {
    const user = await this.db.user.update({ where: { id }, data: { orderAlerts: enabled }, include: profileInclude });
    return toProfile(user);
  }

  async updateRole(id: number, roleId: number): Promise<UserProfile> {
    const user = await this.db.user.update({ where: { id }, data: { roleId }, include: profileInclude });
    return toProfile(user);
  }

  countOpenDeliveries(courierId: number): Promise<number> {
    return this.db.order.count({ where: { courierId, status: { notIn: ["delivered", "cancelled"] } } });
  }

  async updateStatus(id: number, status: UserStatus): Promise<UserProfile> {
    const user = await this.db.user.update({
      where: { id },
      data: { status: DB_STATUS[status] },
      include: profileInclude,
    });
    return toProfile(user);
  }
}
