import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ghlRequest } from "../services/ghl-client.js";
import { toolResult, withErrorHandling } from "./helpers.js";

const locationIdField = z.string().describe("Subaccount ID (obtained via ghl_locations_list)");

export function registerBlogTools(server: McpServer): void {
  server.registerTool(
    "ghl_blogs_list",
    {
      title: "List Blogs",
      description: "Lists the blogs (blog sites) in a subaccount. Use the returned blog ID with the other blog tools.",
      inputSchema: {
        locationId: locationIdField,
        limit: z.number().int().min(1).max(100).default(20),
        skip: z.number().int().min(0).default(0),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(async ({ locationId, limit, skip }: { locationId: string; limit: number; skip: number }) => {
      const data = await ghlRequest({
        method: "GET",
        path: "/blogs/site/all",
        locationId,
        query: { locationId, limit, skip },
      });
      return toolResult(data);
    }),
  );

  server.registerTool(
    "ghl_blogs_list_posts",
    {
      title: "List Blog Posts",
      description: "Lists posts of a blog (blogId from ghl_blogs_list), optionally filtered by status or search text.",
      inputSchema: {
        locationId: locationIdField,
        blogId: z.string().describe("Blog ID (from ghl_blogs_list)"),
        status: z.enum(["ALL", "DRAFT", "PUBLISHED", "SCHEDULED", "ARCHIVED"]).default("ALL"),
        searchTerm: z.string().optional(),
        limit: z.number().int().min(1).max(100).default(20),
        offset: z.number().int().min(0).default(0),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(
      async ({
        locationId,
        blogId,
        status,
        searchTerm,
        limit,
        offset,
      }: {
        locationId: string;
        blogId: string;
        status: string;
        searchTerm?: string;
        limit: number;
        offset: number;
      }) => {
        const data = await ghlRequest({
          method: "GET",
          path: "/blogs/posts/all",
          locationId,
          query: { locationId, blogId, status, searchTerm, limit, offset },
        });
        return toolResult(data);
      },
    ),
  );

  server.registerTool(
    "ghl_blogs_create_post",
    {
      title: "Create Blog Post",
      description: "Creates a new blog post in a blog (blogId from ghl_blogs_list). Saved as a draft unless status says otherwise.",
      inputSchema: {
        locationId: locationIdField,
        blogId: z.string().describe("Blog ID (from ghl_blogs_list)"),
        title: z.string(),
        html: z.string().describe("Post content as HTML"),
        description: z.string().optional().describe("Short summary / meta description"),
        urlSlug: z.string().optional().describe("URL slug, e.g. 'open-house-2027'"),
        imageUrl: z.string().optional().describe("Featured image URL"),
        status: z.enum(["DRAFT", "PUBLISHED", "SCHEDULED"]).default("DRAFT"),
        scheduledAt: z.string().optional().describe("ISO 8601 publish time, when status is SCHEDULED"),
        additionalFields: z
          .record(z.any())
          .optional()
          .describe("Other fields accepted by the API, e.g. author, categories, tags, imageAltText, canonicalLink"),
      },
      annotations: { destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    withErrorHandling(
      async ({
        locationId,
        html,
        additionalFields,
        ...rest
      }: {
        locationId: string;
        blogId: string;
        title: string;
        html: string;
        description?: string;
        urlSlug?: string;
        imageUrl?: string;
        status: string;
        scheduledAt?: string;
        additionalFields?: Record<string, unknown>;
      }) => {
        const data = await ghlRequest({
          method: "POST",
          path: "/blogs/posts",
          locationId,
          body: { locationId, ...rest, rawHTML: html, ...additionalFields },
        });
        return toolResult(data);
      },
    ),
  );
}
