import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ghlRequest } from "../services/ghl-client.js";
import { toolResult, withErrorHandling } from "./helpers.js";

const locationIdField = z.string().describe("Subaccount ID (obtained via ghl_locations_list)");
const DAY_MS = 24 * 60 * 60 * 1000;

export function registerSocialPlannerTools(server: McpServer): void {
  server.registerTool(
    "ghl_social_accounts_list",
    {
      title: "List Social Accounts",
      description:
        "Lists the social media accounts (Facebook, Instagram, LinkedIn, Google Business, TikTok, etc.) connected to Social Planner " +
        "in a subaccount. Use the returned account IDs with ghl_social_posts_create.",
      inputSchema: { locationId: locationIdField },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(async ({ locationId }: { locationId: string }) => {
      const data = await ghlRequest({
        method: "GET",
        path: `/social-media-posting/${locationId}/accounts`,
        locationId,
      });
      return toolResult(data);
    }),
  );

  server.registerTool(
    "ghl_social_posts_list",
    {
      title: "List Social Planner Posts",
      description:
        "Lists social media posts in Social Planner for a subaccount within a date range " +
        "(defaults to the last 30 days through the next 90 days).",
      inputSchema: {
        locationId: locationIdField,
        type: z
          .enum(["all", "recent", "scheduled", "draft", "failed", "in_review", "published", "in_progress", "deleted"])
          .default("all"),
        fromDate: z.string().optional().describe("ISO 8601 start of range"),
        toDate: z.string().optional().describe("ISO 8601 end of range"),
        accountIds: z.array(z.string()).optional().describe("Only posts for these social account IDs"),
        limit: z.number().int().min(1).max(100).default(20),
        skip: z.number().int().min(0).default(0),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(
      async ({
        locationId,
        type,
        fromDate,
        toDate,
        accountIds,
        limit,
        skip,
      }: {
        locationId: string;
        type: string;
        fromDate?: string;
        toDate?: string;
        accountIds?: string[];
        limit: number;
        skip: number;
      }) => {
        const now = Date.now();
        // Listing is a POST in this API, and skip/limit must be numeric strings (JSON numbers are rejected).
        const data = await ghlRequest({
          method: "POST",
          path: `/social-media-posting/${locationId}/posts/list`,
          locationId,
          body: {
            type,
            accounts: accountIds?.join(","),
            skip: String(skip),
            limit: String(limit),
            fromDate: fromDate ?? new Date(now - 30 * DAY_MS).toISOString(),
            toDate: toDate ?? new Date(now + 90 * DAY_MS).toISOString(),
            includeUsers: "false",
          },
        });
        return toolResult(data);
      },
    ),
  );

  server.registerTool(
    "ghl_social_posts_create",
    {
      title: "Create Social Post",
      description:
        "Creates a social media post across connected social accounts (IDs from ghl_social_accounts_list). " +
        "Pass scheduleDate to schedule it; pass status 'draft' to save without publishing.",
      inputSchema: {
        locationId: locationIdField,
        accountIds: z.array(z.string()).min(1).describe("IDs of connected social media accounts"),
        text: z.string().describe("Post text content"),
        mediaUrls: z.array(z.string()).optional().describe("Public HTTPS URLs of image or video attachments"),
        scheduleDate: z.string().optional().describe("ISO 8601 time to publish at"),
        status: z.enum(["draft", "scheduled", "published"]).optional(),
        postType: z.enum(["post", "story", "reel"]).default("post"),
        userId: z.string().optional().describe("GHL user ID to record as the post's creator"),
      },
      annotations: { destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    withErrorHandling(
      async ({
        locationId,
        accountIds,
        text,
        mediaUrls,
        scheduleDate,
        status,
        postType,
        userId,
      }: {
        locationId: string;
        accountIds: string[];
        text: string;
        mediaUrls?: string[];
        scheduleDate?: string;
        status?: string;
        postType: string;
        userId?: string;
      }) => {
        const data = await ghlRequest({
          method: "POST",
          path: `/social-media-posting/${locationId}/posts`,
          locationId,
          body: {
            accountIds,
            summary: text,
            media: mediaUrls?.map((url) => ({ url })),
            scheduleDate,
            status,
            type: postType,
            userId,
          },
        });
        return toolResult(data);
      },
    ),
  );
}
