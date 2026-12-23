import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ghlRequest } from "../services/ghl-client.js";
import { toolResult, withErrorHandling } from "./helpers.js";

const locationIdField = z.string().describe("Subaccount ID (obtained via ghl_locations_list)");

export function registerCustomFieldTools(server: McpServer): void {
  server.registerTool(
    "ghl_custom_fields_list",
    {
      title: "List Custom Fields",
      description: "Lists custom fields configured in a subaccount (contact and opportunity fields; pass model to narrow it).",
      inputSchema: {
        locationId: locationIdField,
        model: z.enum(["contact", "opportunity", "all"]).default("all"),
      },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(async ({ locationId, model }: { locationId: string; model: string }) => {
      const data = await ghlRequest({
        method: "GET",
        path: `/locations/${locationId}/customFields`,
        locationId,
        query: { model },
      });
      return toolResult(data);
    }),
  );

  server.registerTool(
    "ghl_custom_fields_create",
    {
      title: "Create Custom Field",
      description: "Creates a new custom field (on contacts by default, or on opportunities) in a subaccount.",
      inputSchema: {
        locationId: locationIdField,
        name: z.string(),
        dataType: z
          .enum([
            "TEXT",
            "LARGE_TEXT",
            "NUMERICAL",
            "PHONE",
            "MONETORY", // sic: GHL's API spells it this way
            "CHECKBOX",
            "SINGLE_OPTIONS",
            "MULTIPLE_OPTIONS",
            "FLOAT",
            "TIME",
            "DATE",
            "DATE_TIME",
            "TEXTBOX_LIST",
            "FILE_UPLOAD",
            "SIGNATURE",
            "RADIO",
            "URL",
            "RICH_TEXT",
          ])
          .describe("Data type accepted by GHL Custom Fields API (note: money is 'MONETORY', as GHL spells it)"),
        model: z.enum(["contact", "opportunity"]).default("contact"),
        placeholder: z.string().optional(),
        options: z
          .array(z.string())
          .optional()
          .describe("Options for SINGLE_OPTIONS, MULTIPLE_OPTIONS, CHECKBOX and RADIO fields"),
      },
      annotations: { destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    withErrorHandling(async (args: Record<string, unknown>) => {
      const { locationId, ...rest } = args as { locationId: string; [key: string]: unknown };
      const data = await ghlRequest({
        method: "POST",
        path: `/locations/${locationId}/customFields`,
        locationId,
        body: rest,
      });
      return toolResult(data);
    }),
  );

  server.registerTool(
    "ghl_custom_fields_update",
    {
      title: "Update Custom Field",
      description: "Updates an existing custom field.",
      inputSchema: { locationId: locationIdField, fieldId: z.string(), fields: z.record(z.any()) },
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    withErrorHandling(
      async ({
        locationId,
        fieldId,
        fields,
      }: {
        locationId: string;
        fieldId: string;
        fields: Record<string, unknown>;
      }) => {
        const data = await ghlRequest({
          method: "PUT",
          path: `/locations/${locationId}/customFields/${fieldId}`,
          locationId,
          body: fields,
        });
        return toolResult(data);
      },
    ),
  );

  server.registerTool(
    "ghl_custom_values_list",
    {
      title: "List Custom Values",
      description: "Lists custom values (the {{ custom_values.* }} merge fields) configured in a subaccount.",
      inputSchema: { locationId: locationIdField },
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    withErrorHandling(async ({ locationId }: { locationId: string }) => {
      const data = await ghlRequest({
        method: "GET",
        path: `/locations/${locationId}/customValues`,
        locationId,
      });
      return toolResult(data);
    }),
  );

  server.registerTool(
    "ghl_custom_values_create",
    {
      title: "Create Custom Value",
      description: "Creates a new custom value in a subaccount.",
      inputSchema: { locationId: locationIdField, name: z.string(), value: z.string() },
      annotations: { destructiveHint: false, idempotentHint: false, openWorldHint: true },
    },
    withErrorHandling(async ({ locationId, name, value }: { locationId: string; name: string; value: string }) => {
      const data = await ghlRequest({
        method: "POST",
        path: `/locations/${locationId}/customValues`,
        locationId,
        body: { name, value },
      });
      return toolResult(data);
    }),
  );

  server.registerTool(
    "ghl_custom_values_update",
    {
      title: "Update Custom Value",
      description: "Updates an existing custom value.",
      inputSchema: { locationId: locationIdField, customValueId: z.string(), value: z.string() },
      annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: true },
    },
    withErrorHandling(
      async ({
        locationId,
        customValueId,
        value,
      }: {
        locationId: string;
        customValueId: string;
        value: string;
      }) => {
        const data = await ghlRequest({
          method: "PUT",
          path: `/locations/${locationId}/customValues/${customValueId}`,
          locationId,
          body: { value },
        });
        return toolResult(data);
      },
    ),
  );
}
