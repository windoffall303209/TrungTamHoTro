import { Injectable } from "@nestjs/common";
import { PrismaService } from "../../core/database/prisma.service.js";
import { Prisma } from "../../generated/prisma/client.js";

export type UserWithRoles = {
  id: string; username: string; email: string | null; emailVerifiedAt: Date | null; passwordHash: string | null; displayName: string; status: string; locale: string;
  mfaSecretEncrypted: string | null; mfaEnabledAt: Date | null; avatarObjectKey: string | null; avatarMimeType: string | null; avatarUpdatedAt: Date | null;
  roles: Array<{ role: { code: string; name: string; permissions: Array<{ permission: { code: string } }> } }>;
};

interface SqlRoleEntry {
  code: string;
  name: string;
  permissions: string[];
}

interface UserWithRolesSqlRow {
  id: string;
  username: string;
  email: string | null;
  emailVerifiedAt: Date | null;
  passwordHash: string | null;
  displayName: string;
  status: string;
  locale: string;
  mfaSecretEncrypted: string | null;
  mfaEnabledAt: Date | null;
  avatarObjectKey: string | null;
  avatarMimeType: string | null;
  avatarUpdatedAt: Date | null;
  rolesJson: SqlRoleEntry[] | string | null;
}

interface ResolvedSessionSqlRow {
  sessionId: string;
  currentRoleCode: string;
  expiresAt: Date;
  lastSeenAt: Date;
  revokedAt: Date | null;
  userId: string;
  username: string;
  email: string | null;
  emailVerifiedAt: Date | null;
  displayName: string;
  status: string;
  locale: string;
  mfaEnabledAt: Date | null;
  avatarObjectKey: string | null;
  avatarMimeType: string | null;
  avatarUpdatedAt: Date | null;
  rolesJson: SqlRoleEntry[] | string | null;
}

/** Chuẩn hóa JSON vai trò/quyền trả về từ truy vấn JOIN PostgreSQL sang cấu trúc UserWithRoles thống nhất. */
function parseSqlRoles(raw: SqlRoleEntry[] | string | null | undefined): UserWithRoles["roles"] {
  const parsed = typeof raw === "string" ? (JSON.parse(raw) as SqlRoleEntry[]) : raw;
  if (!Array.isArray(parsed)) return [];
  return parsed.map((entry) => ({
    role: {
      code: entry.code,
      name: entry.name,
      permissions: Array.isArray(entry.permissions)
        ? entry.permissions.map((code) => ({ permission: { code } }))
        : [],
    },
  }));
}

/** Đọc tài khoản và phiên đăng nhập kèm vai trò và quyền trong cùng một truy vấn. */
@Injectable()
export class AuthRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Đọc phiên, hồ sơ, vai trò và quyền trực tiếp từ PostgreSQL trong đúng 1 truy vấn SQL; giữ fallback cho unit test mock. */
  async loadSessionByTokenHash(tokenHash: string): Promise<{
    id: string;
    currentRoleCode: string;
    expiresAt: Date;
    lastSeenAt: Date;
    revokedAt: Date | null;
    user: UserWithRoles;
  } | null> {
    if (typeof this.prisma.$queryRaw !== "function") {
      return this.prisma.authSession.findUnique({
        where: { tokenHash },
        include: { user: { include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } } } },
      });
    }
    const rows = await this.prisma.$queryRaw<ResolvedSessionSqlRow[]>`
      SELECT
        s.id AS "sessionId",
        s.current_role_code AS "currentRoleCode",
        s.expires_at AS "expiresAt",
        s.last_seen_at AS "lastSeenAt",
        s.revoked_at AS "revokedAt",
        u.id AS "userId",
        u.username,
        u.email,
        u.email_verified_at AS "emailVerifiedAt",
        u.display_name AS "displayName",
        u.status::text AS "status",
        u.locale,
        u.mfa_enabled_at AS "mfaEnabledAt",
        u.avatar_object_key AS "avatarObjectKey",
        u.avatar_mime_type AS "avatarMimeType",
        u.avatar_updated_at AS "avatarUpdatedAt",
        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'code', r.code,
                'name', r.name,
                'permissions', COALESCE(
                  (
                    SELECT json_agg(p.code ORDER BY p.code)
                    FROM role_permissions rp
                    JOIN permissions p ON p.id = rp.permission_id
                    WHERE rp.role_id = r.id
                  ),
                  '[]'::json
                )
              )
              ORDER BY ur.role_id
            )
            FROM user_roles ur
            JOIN roles r ON r.id = ur.role_id
            WHERE ur.user_id = u.id
          ),
          '[]'::json
        ) AS "rolesJson"
      FROM auth_sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ${tokenHash}
      LIMIT 1
    `;
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.sessionId,
      currentRoleCode: row.currentRoleCode,
      expiresAt: row.expiresAt instanceof Date ? row.expiresAt : new Date(row.expiresAt),
      lastSeenAt: row.lastSeenAt instanceof Date ? row.lastSeenAt : new Date(row.lastSeenAt),
      revokedAt: row.revokedAt ? (row.revokedAt instanceof Date ? row.revokedAt : new Date(row.revokedAt)) : null,
      user: {
        id: row.userId,
        username: row.username,
        email: row.email,
        emailVerifiedAt: row.emailVerifiedAt ? (row.emailVerifiedAt instanceof Date ? row.emailVerifiedAt : new Date(row.emailVerifiedAt)) : null,
        passwordHash: null,
        displayName: row.displayName,
        status: row.status,
        locale: row.locale,
        mfaSecretEncrypted: null,
        mfaEnabledAt: row.mfaEnabledAt ? (row.mfaEnabledAt instanceof Date ? row.mfaEnabledAt : new Date(row.mfaEnabledAt)) : null,
        avatarObjectKey: row.avatarObjectKey,
        avatarMimeType: row.avatarMimeType,
        avatarUpdatedAt: row.avatarUpdatedAt ? (row.avatarUpdatedAt instanceof Date ? row.avatarUpdatedAt : new Date(row.avatarUpdatedAt)) : null,
        roles: parseSqlRoles(row.rolesJson),
      },
    };
  }

  /** Tải một tài khoản kèm toàn bộ vai trò và quyền trong 1 truy vấn SQL theo khóa duy nhất (id, username hoặc email). */
  private async loadUserWithRolesSql(
    lookup: { kind: "id" | "username" | "email"; value: string },
  ): Promise<UserWithRoles | null> {
    if (typeof this.prisma.$queryRaw !== "function") {
      const where =
        lookup.kind === "id"
          ? { id: lookup.value }
          : lookup.kind === "username"
            ? { username: lookup.value }
            : { email: lookup.value };
      return this.prisma.user.findUnique({
        where,
        include: { roles: { include: { role: { include: { permissions: { include: { permission: true } } } } } } },
      });
    }
    // Tên cột cố định theo loại tra cứu, Prisma truyền giá trị dưới dạng tham số.
    const predicate =
      lookup.kind === "username"
        ? Prisma.sql`u.username = ${lookup.value}`
        : lookup.kind === "email"
          ? Prisma.sql`u.email = ${lookup.value}`
          : Prisma.sql`u.id = ${lookup.value}`;
    const rows = await this.prisma.$queryRaw<UserWithRolesSqlRow[]>`
      SELECT
        u.id, u.username, u.email, u.email_verified_at AS "emailVerifiedAt",
        u.password_hash AS "passwordHash", u.display_name AS "displayName",
        u.status::text AS "status", u.locale,
        u.mfa_secret_encrypted AS "mfaSecretEncrypted", u.mfa_enabled_at AS "mfaEnabledAt",
        u.avatar_object_key AS "avatarObjectKey", u.avatar_mime_type AS "avatarMimeType",
        u.avatar_updated_at AS "avatarUpdatedAt",
        COALESCE((
          SELECT json_agg(
            json_build_object(
              'code', r.code, 'name', r.name,
              'permissions', COALESCE((
                SELECT json_agg(p.code ORDER BY p.code)
                FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id
                WHERE rp.role_id = r.id
              ), '[]'::json)
            ) ORDER BY ur.role_id
          )
          FROM user_roles ur JOIN roles r ON r.id = ur.role_id
          WHERE ur.user_id = u.id
        ), '[]'::json) AS "rolesJson"
      FROM users u
      WHERE ${predicate}
      LIMIT 1
    `;
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      username: row.username,
      email: row.email,
      emailVerifiedAt: row.emailVerifiedAt ? (row.emailVerifiedAt instanceof Date ? row.emailVerifiedAt : new Date(row.emailVerifiedAt)) : null,
      passwordHash: row.passwordHash,
      displayName: row.displayName,
      status: row.status,
      locale: row.locale,
      mfaSecretEncrypted: row.mfaSecretEncrypted,
      mfaEnabledAt: row.mfaEnabledAt ? (row.mfaEnabledAt instanceof Date ? row.mfaEnabledAt : new Date(row.mfaEnabledAt)) : null,
      avatarObjectKey: row.avatarObjectKey,
      avatarMimeType: row.avatarMimeType,
      avatarUpdatedAt: row.avatarUpdatedAt ? (row.avatarUpdatedAt instanceof Date ? row.avatarUpdatedAt : new Date(row.avatarUpdatedAt)) : null,
      roles: parseSqlRoles(row.rolesJson),
    };
  }

  /** Tải người dùng và toàn bộ vai trò/quyền cần cho xác thực theo email trong 1 truy vấn SQL. */
  loadUserByEmail(email: string): Promise<UserWithRoles | null> {
    return this.loadUserWithRolesSql({ kind: "email", value: email.trim().toLowerCase() });
  }

  /** Tải người dùng và ma trận quyền theo tên đăng nhập đã chuẩn hóa trong 1 truy vấn SQL. */
  loadUserByUsername(username: string): Promise<UserWithRoles | null> {
    return this.loadUserWithRolesSql({ kind: "username", value: username.trim().toLowerCase() });
  }

  /** Tải người dùng theo khóa chính với cùng cấu trúc vai trò dùng để tạo phiên trong 1 truy vấn SQL. */
  loadUser(userId: string): Promise<UserWithRoles | null> {
    return this.loadUserWithRolesSql({ kind: "id", value: userId });
  }
}
