# AI Dev Control Center

This is the clean local control surface for the containerized AI Dev System.

## Engineering Workflow

1. Mount repositories under `/workspace`.
2. Call `begin_task` with the container path.
3. Load only the routed skills and bounded project context.
4. Implement, verify, and complete the task with machine-readable evidence.

## Privacy Boundary

- Knowledge, task state, search indexes, and artifacts stay in the local Docker volume.
- No password notes or owner project contexts are included in the image.
- The MCP transport is local stdio; no remote listener is enabled.

## Project memory

After significant changes to repository structure, commands, or risks, use
`refresh_project_memory` on the repository. This refreshes the short Project
Brief and project map in `.ai-dev/`. Update the registered project card and
search index when those are part of the task. Review the resulting summary
and map before using them as context for the next agent. The existing
`обнови память проекта` shortcut invokes this workflow.

## Search presets

Call `list_search_presets` to find the appropriate scope and ranking mix,
then pass its name to `preset_search` with your question. Use the docs preset
for knowledge notes, the code preset for files and commands, and the skills
preset to find guidance. If a result is surprising, `explain_search` shows
the ranking signals and reranking decisions for the returned results.

See [[09-mcp/Semantic Search|Semantic Search]] to enable local embeddings and
[[09-mcp/Search Index|Search Index]] to check the freshness of the index.
