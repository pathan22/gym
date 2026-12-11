import firebaseConfig from "../../firebase-applet-config.json";
import { EnterpriseTenantConfig, Gym } from "../types/saas";

export interface TenantDeploymentDescriptor {
  gymId: string;
  mode: "shared_saas" | "dedicated_enterprise";
  projectId: string;
  databaseId: string;
  customDomain: string;
  isolationNamespace: string;
  usesDedicatedProject: boolean;
}

export const DEFAULT_ENTERPRISE_CONFIG: EnterpriseTenantConfig = {
  mode: "shared_saas",
};

/**
 * Resolves the deployment target for a gym tenant.
 * Standard SaaS gyms always share the central platform Firebase project & Firestore database
 * with logical path + security rule isolation under /gyms/{gymId}.
 * Enterprise tenants can opt-in to a dedicated project/database pointer configured by Super Admin.
 */
export function resolveTenantDeployment(gym?: Partial<Gym> | null): TenantDeploymentDescriptor {
  const gymId = gym?.id || "unassigned";
  const cfg = gym?.enterpriseConfig;
  const isDedicated =
    cfg?.mode === "dedicated_enterprise" &&
    Boolean(cfg.dedicatedProjectId && cfg.dedicatedProjectId.trim());

  return {
    gymId,
    mode: isDedicated ? "dedicated_enterprise" : "shared_saas",
    projectId: isDedicated ? cfg!.dedicatedProjectId!.trim() : firebaseConfig.projectId,
    databaseId: isDedicated
      ? (cfg!.dedicatedDatabaseId || "(default)").trim()
      : firebaseConfig.firestoreDatabaseId,
    customDomain: cfg?.customDomain?.trim() || "",
    isolationNamespace: `/gyms/${gymId}`,
    usesDedicatedProject: isDedicated,
  };
}
