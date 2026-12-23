import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ghlRequest } from "../services/ghl-client.js";
import { readAgencyCredentials } from "../db/agencies.js";
import { getTenantCompanyId } from "../tenant-context.js";
import { toolResult, withErrorHandling } from "./helpers.js";

const locationIdField = z.string().describe("Subaccount ID (obtained via ghl_locations_list)");

export function registerEmailTools(server: McpServer): void {
  server.registerTool(
    "ghl_emails_list_templates",
    {
      title: "List Email Templates",
      description: "Lists email builder templates configured in a subaccount, optionally filtered by name.",
      inputSchema: {
        locationId: locationIdField,
        search: z.string().optional().describe("Filter templates by name"),
        limit: z.number().int().min(1).max(100).default(20),
        offset: z.number().int().min(0).default(0),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(
      async ({ locationId, search, limit, offset }: { locationId: string; search?: string; limit: number; offset: number }) => {
        const data = await ghlRequest({
          method: "GET",
          path: "/emails/builder",
          locationId,
          query: { locationId, search, limit, offset },
        });
        return toolResult(data);
      },
    ),
  );

  server.registerTool(
    "ghl_emails_get_template",
    {
      title: "Get Email Template",
      description: "Returns full details and HTML content of an email builder template by templateId.",
      inputSchema: { locationId: locationIdField, templateId: z.string() },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(async ({ locationId, templateId }: { locationId: string; templateId: string }) => {
      // There is no GET /emails/builder/{id}; this is the documented single-template endpoint.
      const data = await ghlRequest({
        method: "GET",
        path: `/emails/public/v2/locations/${locationId}/templates/${templateId}`,
        locationId,
      });
      return toolResult(data);
    }),
  );

  server.registerTool(
    "ghl_emails_create_builder_template",
    {
      title: "Create Email Builder Template",
      description:
        "Creates a new HTML email template in the Email Builder for a subaccount and saves the given HTML into it. " +
        "Returns the new templateId.",
      inputSchema: {
        locationId: locationIdField,
        title: z.string().describe("Template title or name"),
        html: z.string().describe("Full HTML of the email body"),
        previewText: z.string().optional(),
      },
      annotations: { destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    withErrorHandling(
      async ({
        locationId,
        title,
        html,
        previewText,
      }: {
        locationId: string;
        title: string;
        html: string;
        previewText?: string;
      }) => {
        // Creating a template and saving its HTML are two separate GHL calls:
        // POST /emails/builder returns the new id in `redirect`, then POST /emails/builder/data stores the body.
        const created = await ghlRequest<{ redirect: string }>({
          method: "POST",
          path: "/emails/builder",
          locationId,
          body: { locationId, title, name: title, type: "html", importProvider: "other", previewText },
        });
        const templateId = created.redirect;

        const creds = await readAgencyCredentials(getTenantCompanyId());
        await ghlRequest({
          method: "POST",
          path: "/emails/builder/data",
          locationId,
          body: {
            locationId,
            templateId,
            updatedBy: creds?.userId ?? "",
            editorType: "html",
            html,
            previewText,
            dnd: { elements: [], attrs: {}, templateSettings: {} },
          },
        });
        return toolResult({ templateId, title });
      },
    ),
  );

  server.registerTool(
    "ghl_emails_list_campaigns",
    {
      title: "List Email Campaigns",
      description: "Lists email campaigns (bulk/scheduled emails) created in a subaccount.",
      inputSchema: {
        locationId: locationIdField,
        name: z.string().optional().describe("Filter campaigns by name"),
        status: z
          .enum(["active", "pause", "complete", "cancelled", "retry", "draft", "resend-scheduled", "processing"])
          .optional(),
        limit: z.number().int().min(1).max(100).default(20),
        offset: z.number().int().min(0).default(0),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(
      async ({
        locationId,
        name,
        status,
        limit,
        offset,
      }: {
        locationId: string;
        name?: string;
        status?: string;
        limit: number;
        offset: number;
      }) => {
        // There is no GET /emails/campaigns; campaigns are listed by GET /emails/schedule.
        const data = await ghlRequest({
          method: "GET",
          path: "/emails/schedule",
          locationId,
          query: { locationId, name, status, limit, offset },
        });
        return toolResult(data);
      },
    ),
  );
}
