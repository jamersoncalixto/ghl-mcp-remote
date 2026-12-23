import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ghlRequest } from "../services/ghl-client.js";
import { toolResult, withErrorHandling } from "./helpers.js";

const locationIdField = z.string().describe("Subaccount ID (obtained via ghl_locations_list)");

export function registerFunnelTools(server: McpServer): void {
  server.registerTool(
    "ghl_funnels_list",
    {
      title: "List Funnels",
      description: "Lists page funnels configured in a subaccount.",
      inputSchema: {
        locationId: locationIdField,
        name: z.string().optional().describe("Filter by funnel name"),
        type: z.string().optional().describe("Funnel type filter, e.g. funnel or website"),
        limit: z.number().int().min(1).max(100).default(20),
        offset: z.number().int().min(0).default(0),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(
      async ({
        locationId,
        name,
        type,
        limit,
        offset,
      }: {
        locationId: string;
        name?: string;
        type?: string;
        limit: number;
        offset: number;
      }) => {
        const data = await ghlRequest({
          method: "GET",
          path: "/funnels/funnel/list",
          locationId,
          query: { locationId, name, type, limit, offset },
        });
        return toolResult(data);
      },
    ),
  );

  server.registerTool(
    "ghl_funnels_list_pages",
    {
      title: "List Funnel Pages",
      description: "Lists pages that belong to a specific funnel.",
      inputSchema: {
        locationId: locationIdField,
        funnelId: z.string(),
        limit: z.number().int().min(1).max(100).default(50),
        offset: z.number().int().min(0).default(0),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(
      async ({
        locationId,
        funnelId,
        limit,
        offset,
      }: {
        locationId: string;
        funnelId: string;
        limit: number;
        offset: number;
      }) => {
        // limit and offset are required by this endpoint.
        const data = await ghlRequest({
          method: "GET",
          path: "/funnels/page",
          locationId,
          query: { locationId, funnelId, limit, offset },
        });
        return toolResult(data);
      },
    ),
  );
}
