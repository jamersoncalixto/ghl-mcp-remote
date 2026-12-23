import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ghlRequest } from "../services/ghl-client.js";
import { toolResult, withErrorHandling } from "./helpers.js";

const locationIdField = z.string().describe("Subaccount ID (obtained via ghl_locations_list)");

export function registerOpportunityTools(server: McpServer): void {
  server.registerTool(
    "ghl_pipelines_list",
    {
      title: "List Pipelines",
      description: "Lists sales pipelines in a subaccount, including their stages (use the stage IDs to filter or move opportunities).",
      inputSchema: { locationId: locationIdField },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(async ({ locationId }: { locationId: string }) => {
      const data = await ghlRequest({
        method: "GET",
        path: "/opportunities/pipelines",
        locationId,
        query: { locationId },
      });
      return toolResult(data);
    }),
  );

  server.registerTool(
    "ghl_opportunities_search",
    {
      title: "Search Opportunities",
      description:
        "Search or list opportunities in a subaccount, optionally filtering by text, pipeline, stage, status, contact, or assigned user. " +
        "Results are paginated: pass page=2, 3, ... to get more.",
      inputSchema: {
        locationId: locationIdField,
        query: z.string().optional().describe("Free-text search (opportunity name, contact name, email, phone)"),
        pipelineId: z.string().optional().describe("Pipeline ID (from ghl_pipelines_list)"),
        pipelineStageId: z.string().optional().describe("Pipeline stage ID (from ghl_pipelines_list)"),
        contactId: z.string().optional(),
        assignedTo: z.string().optional().describe("User ID the opportunity is assigned to"),
        status: z.enum(["open", "won", "lost", "abandoned", "all"]).optional(),
        order: z.enum(["added_asc", "added_desc"]).optional(),
        page: z.number().int().min(1).default(1),
        limit: z.number().int().min(1).max(100).default(20),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(
      async (args: {
        locationId: string;
        query?: string;
        pipelineId?: string;
        pipelineStageId?: string;
        contactId?: string;
        assignedTo?: string;
        status?: string;
        order?: string;
        page: number;
        limit: number;
      }) => {
        // GHL's search endpoint uses snake_case query params; camelCase ones are rejected.
        const data = await ghlRequest({
          method: "GET",
          path: "/opportunities/search",
          locationId: args.locationId,
          query: {
            location_id: args.locationId,
            q: args.query,
            pipeline_id: args.pipelineId,
            pipeline_stage_id: args.pipelineStageId,
            contact_id: args.contactId,
            assigned_to: args.assignedTo,
            status: args.status,
            order: args.order,
            page: args.page,
            limit: args.limit,
          },
        });
        return toolResult(data);
      },
    ),
  );

  server.registerTool(
    "ghl_opportunities_get",
    {
      title: "Get Opportunity",
      description: "Returns opportunity details by ID.",
      inputSchema: { locationId: locationIdField, opportunityId: z.string() },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(async ({ locationId, opportunityId }: { locationId: string; opportunityId: string }) => {
      const data = await ghlRequest({ method: "GET", path: `/opportunities/${opportunityId}`, locationId });
      return toolResult(data);
    }),
  );

  server.registerTool(
    "ghl_opportunities_create",
    {
      title: "Create Opportunity",
      description: "Creates a new opportunity in a pipeline stage for a contact.",
      inputSchema: {
        locationId: locationIdField,
        pipelineId: z.string(),
        pipelineStageId: z.string(),
        name: z.string(),
        contactId: z.string(),
        monetaryValue: z.number().optional(),
        status: z.enum(["open", "won", "lost", "abandoned"]).default("open"),
        assignedTo: z.string().optional().describe("User ID to assign the opportunity to"),
        additionalFields: z
          .record(z.any())
          .optional()
          .describe("Other fields accepted by the API, e.g. customFields, source, lostReasonId"),
      },
      annotations: { destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    withErrorHandling(async (args: Record<string, unknown>) => {
      const { locationId, additionalFields, ...rest } = args as {
        locationId: string;
        additionalFields?: Record<string, unknown>;
        [key: string]: unknown;
      };
      const data = await ghlRequest({
        method: "POST",
        path: "/opportunities/",
        locationId,
        body: { locationId, ...rest, ...additionalFields },
      });
      return toolResult(data);
    }),
  );

  server.registerTool(
    "ghl_opportunities_update",
    {
      title: "Update Opportunity",
      description:
        "Updates fields on an opportunity. Accepted fields: name, pipelineId, pipelineStageId, status (open|won|lost|abandoned), " +
        "monetaryValue, assignedTo, lostReasonId, customFields. To move stages, pass pipelineStageId (and pipelineId if changing pipeline).",
      inputSchema: { locationId: locationIdField, opportunityId: z.string(), fields: z.record(z.any()) },
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    withErrorHandling(
      async ({
        locationId,
        opportunityId,
        fields,
      }: {
        locationId: string;
        opportunityId: string;
        fields: Record<string, unknown>;
      }) => {
        const data = await ghlRequest({
          method: "PUT",
          path: `/opportunities/${opportunityId}`,
          locationId,
          body: fields,
        });
        return toolResult(data);
      },
    ),
  );

  server.registerTool(
    "ghl_opportunities_delete",
    {
      title: "Delete Opportunity",
      description: "Permanently deletes an opportunity.",
      inputSchema: { locationId: locationIdField, opportunityId: z.string() },
      annotations: { destructiveHint: true, idempotentHint: true, openWorldHint: true },
    },
    withErrorHandling(async ({ locationId, opportunityId }: { locationId: string; opportunityId: string }) => {
      const data = await ghlRequest({ method: "DELETE", path: `/opportunities/${opportunityId}`, locationId });
      return toolResult(data ?? { deleted: true, opportunityId });
    }),
  );
}
