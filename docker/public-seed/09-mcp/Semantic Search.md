# Semantic Search

AI Dev System combines keyword search, sparse semantic matching, and dense
vector similarity in `hybrid_search`. Use keyword search for exact identifiers
and hybrid search to find related notes even when the words differ. For
example, a Russian question can retrieve an English note when both describe
the same task.

## Install BGE-M3

The 3.0 embeddings backend runs the pinned BGE-M3 ONNX export locally on CPU
and produces normalized 1,024-dimensional vectors. The Python backend was
removed. Run `ai-dev setup --model` to install the verified export and build
the dense index. In a source checkout use `npm run setup -- --model` from
`ai-dev-mcp-server`.

Run `ai-dev model doctor` to check the native binding, model files, and a
trial embedding. In an MCP session, `embedding_status` explains whether
the local model is available. If weights are unavailable, keyword and sparse
semantic search remain available.

See [[09-mcp/Search Index|Search Index]] for document coverage and refresh.
