import type { NextConfig } from "next";
import { withWorkflow } from "workflow/next";
const config: NextConfig = { reactStrictMode: true, poweredByHeader: false };
export default withWorkflow(config);