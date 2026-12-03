export type InspectionPolicy = {
  mode: "deny" | "allow";
  deniedTags: string[];
  allowedTags: string[];
  requiredTags: string[];
};
