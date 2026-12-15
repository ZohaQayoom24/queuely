import { NextResponse } from "next/server";

import pool from "@/lib/db";
import { requireRole, AuthorizationError } from "@/lib/authorization";
import { ROLES } from "@/constants/roles";
import { readJsonBody, RequestBodyError } from "@/lib/request-body";
import { checkRateLimit } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/client-ip";

import {
  createPlanSchema,
  updatePlanSchema,
  updatePlanStatusSchema,
} from "@/validators/plan";

import {
  createPlan,
  updatePlan,
  updatePlanStatus,
} from "@/services/planService";

export const runtime = "nodejs";

function verifySameOrigin(request) {
  const origin = request.headers.get("origin");
  const requestOrigin = new URL(request.url).origin;

  return Boolean(origin && origin === requestOrigin);
}

function verifyJsonContentType(request) {
  const contentType = request.headers.get("content-type") || "";

  return /^application\/json(?:\s*;|$)/i.test(contentType);
}

async function applyRateLimit(currentUser, clientIp, operation) {
  return checkRateLimit({
    identifier: `plan-${operation}:${currentUser.id}:${clientIp}`,
    limit: 30,
    windowSeconds: 900,
  });
}

function handleKnownError(error) {
  if (error instanceof AuthorizationError) {
    return NextResponse.json(
      { success: false, message: error.message },
      { status: error.status },
    );
  }

  if (error instanceof RequestBodyError) {
    return NextResponse.json(
      { success: false, message: error.message },
      { status: error.status },
    );
  }

  if (error.code === "ER_DUP_ENTRY") {
    return NextResponse.json(
      {
        success: false,
        message: "A plan with this name already exists.",
      },
      { status: 409 },
    );
  }

  return null;
}

export async function GET() {
  try {
    await requireRole([ROLES.SUPER_ADMIN]);

    const [plans] = await pool.execute(`
      SELECT
        id,
        plan_name AS planName,
        description,
        monthly_price AS monthlyPrice,
        yearly_price AS yearlyPrice,
        is_active AS isActive,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM subscription_plans
      ORDER BY id ASC
    `);

    return NextResponse.json({
      success: true,
      plans,
    });
  } catch (error) {
    const knownError = handleKnownError(error);

    if (knownError) return knownError;

    console.error("Plans GET API error:", error.message);

    return NextResponse.json(
      { success: false, message: "Unable to load subscription plans." },
      { status: 500 },
    );
  }
}

export async function POST(request) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json(
        { success: false, message: "Request not allowed." },
        { status: 403 },
      );
    }

    const currentUser = await requireRole([ROLES.SUPER_ADMIN]);

    if (!verifyJsonContentType(request)) {
      return NextResponse.json(
        { success: false, message: "Invalid request." },
        { status: 415 },
      );
    }

    const body = await readJsonBody(request, 4096);
    const validation = createPlanSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please check the subscription plan details.",
          errors: validation.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const clientIp = getClientIp(request);
    const rateLimit = await applyRateLimit(currentUser, clientIp, "create");

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many requests. Please try again later.",
        },
        { status: 429, headers: { "Retry-After": "900" } },
      );
    }

    const result = await createPlan({
      ...validation.data,
      actorUserId: currentUser.id,
      ipAddress: clientIp,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    const knownError = handleKnownError(error);

    if (knownError) return knownError;

    console.error("Plans POST API error:", error.message);

    return NextResponse.json(
      { success: false, message: "Unable to create subscription plan." },
      { status: 500 },
    );
  }
}

export async function PATCH(request) {
  try {
    if (!verifySameOrigin(request)) {
      return NextResponse.json(
        { success: false, message: "Request not allowed." },
        { status: 403 },
      );
    }

    const currentUser = await requireRole([ROLES.SUPER_ADMIN]);

    if (!verifyJsonContentType(request)) {
      return NextResponse.json(
        { success: false, message: "Invalid request." },
        { status: 415 },
      );
    }

    const body = await readJsonBody(request, 4096);

    const isStatusUpdate =
      body &&
      typeof body === "object" &&
      !Array.isArray(body) &&
      Object.prototype.hasOwnProperty.call(body, "isActive");

    const validation = isStatusUpdate
      ? updatePlanStatusSchema.safeParse(body)
      : updatePlanSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          message: "Please check the submitted plan details.",
          errors: validation.error.flatten().fieldErrors,
        },
        { status: 400 },
      );
    }

    const clientIp = getClientIp(request);
    const rateLimit = await applyRateLimit(currentUser, clientIp, "update");

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many requests. Please try again later.",
        },
        { status: 429, headers: { "Retry-After": "900" } },
      );
    }

    const result = isStatusUpdate
      ? await updatePlanStatus({
          ...validation.data,
          actorUserId: currentUser.id,
          ipAddress: clientIp,
        })
      : await updatePlan({
          ...validation.data,
          actorUserId: currentUser.id,
          ipAddress: clientIp,
        });

    if (!result.success) {
      return NextResponse.json(
        { success: false, message: result.message },
        { status: result.status || 400 },
      );
    }

    return NextResponse.json(result);
  } catch (error) {
    const knownError = handleKnownError(error);

    if (knownError) return knownError;

    console.error("Plans PATCH API error:", error.message);

    return NextResponse.json(
      { success: false, message: "Unable to update subscription plan." },
      { status: 500 },
    );
  }
}
