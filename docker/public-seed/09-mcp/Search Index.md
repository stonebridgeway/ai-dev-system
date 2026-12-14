# Search Index

The search index is a local SQLite database. It covers vault notes, project
records and associated agent files, plus skill metadata. Full-text search
uses FTS5. Hybrid search can also use dense vectors from the local BGE-M3 model.

Call `search_index_status` to check freshness. It reports added, changed, and
deleted documents, along with the number of dense documents and
`dense_pending_documents`. Normal searches refresh a stale lexical index
before querying it. This self-healing refresh preserves dense vectors for
unchanged documents and removes stale vectors from changed or deleted ones.

Use `rebuild_search_index` when you need an explicit rebuild. Set
`dense_embeddings: true` to embed documents and leave `dense_incremental`
enabled to reuse vectors for unchanged documents. Match the query model to
the stored backend, revision, and dtype. To replace 2.x Python embeddings
with ONNX embeddings, run `ai-dev setup --model`.

See [[09-mcp/Semantic Search|Semantic Search]] for model setup and diagnostics.
