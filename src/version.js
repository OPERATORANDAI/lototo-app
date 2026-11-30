// Version of the app (CLAUDE.md "Versiebeleid"). The single source is "version" in package.json;
// this copy and the one in sw.js are kept equal by `node scripts/version.js <version>` and checked
// by test/offline.test.js. Shown on every LOTOTO, so an audit can trace which version made it.
export const VERSION = '0.1.0';
