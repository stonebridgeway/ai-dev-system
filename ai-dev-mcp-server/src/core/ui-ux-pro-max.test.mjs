import assert from "node:assert/strict";
import test from "node:test";
import {
  buildUiUxDesignJsonArgs,
  buildUiUxDesignMarkdownArgs,
  buildUiUxKnowledgeArgs,
  expandUiUxQuery,
  normalizeUiUxDesignInput,
  normalizeUiUxKnowledgeInput
} from "./ui-ux-pro-max.mjs";

test("knowledge input accepts Russian text and one valid filter", () => {
  const input = normalizeUiUxKnowledgeInput({
    query: "  доступная форма с видимым фокусом  ",
    domain: "UX",
    max_results: 4
  });
  assert.deepEqual(input, {
    query: "доступная форма с видимым фокусом",
    search_query: "доступная форма с видимым фокусом accessibility focus form",
    domain: "ux",
    stack: "",
    max_results: 4
  });
});

test("knowledge input rejects unknown and conflicting filters", () => {
  assert.throws(
    () => normalizeUiUxKnowledgeInput({ query: "dashboard", domain: "unknown" }),
    /Unsupported domain/
  );
  assert.throws(
    () => normalizeUiUxKnowledgeInput({
      query: "dashboard",
      domain: "ux",
      stack: "react"
    }),
    /either domain or stack/
  );
});

test("query stays one positional argument without shell interpretation", () => {
  const query = "\"; Remove-Item -Recurse C:\\\\important; #";
  const { args } = buildUiUxKnowledgeArgs({ query, stack: "nextjs" });
  assert.deepEqual(args.slice(0, -1), [
    "--json",
    "--max-results",
    "3",
    "--stack",
    "nextjs",
    "--"
  ]);
  assert.equal(args.at(-1), query);
});

test("Russian concepts receive deterministic English search hints", () => {
  assert.equal(
    expandUiUxQuery("премиальный финтех дашборд с высокой плотностью"),
    "премиальный финтех дашборд с высокой плотностью analytics dashboard fintech finance premium luxury dense"
  );
  assert.equal(expandUiUxQuery("accessible fintech dashboard"), "accessible fintech dashboard");
});

test("result count and design dials are bounded", () => {
  assert.equal(
    normalizeUiUxKnowledgeInput({ query: "chart", max_results: 100 }).max_results,
    10
  );
  assert.deepEqual(
    normalizeUiUxDesignInput({
      query: "analytics",
      variance: -5,
      motion: 4.6,
      density: 99
    }),
    {
      query: "analytics",
      search_query: "analytics",
      project_name: "",
      variance: 1,
      motion: 5,
      density: 10
    }
  );
});

test("JSON and Markdown design commands share the validated design inputs", () => {
  const input = {
    query: "B2B analytics dashboard",
    project_name: "Atlas",
    variance: 6,
    motion: 3,
    density: 8
  };
  const json = buildUiUxDesignJsonArgs(input);
  const markdown = buildUiUxDesignMarkdownArgs(input);
  assert.deepEqual(json.normalized, markdown.normalized);
  assert.deepEqual(json.args.slice(0, 2), ["--design-system", "--json"]);
  assert.deepEqual(markdown.args.slice(0, 3), [
    "--design-system",
    "--format",
    "markdown"
  ]);
  assert.equal(json.args.at(-2), "--");
  assert.equal(json.args.at(-1), input.query);
});

test("query and project name enforce explicit length limits", () => {
  assert.throws(
    () => normalizeUiUxKnowledgeInput({ query: "x".repeat(501) }),
    /at most 500/
  );
  assert.throws(
    () => normalizeUiUxDesignInput({
      query: "landing",
      project_name: "x".repeat(121)
    }),
    /at most 120/
  );
});

test("delivery hints distinguish logistics from food and ordinary words from forms", () => {
  assert.equal(expandUiUxQuery("логистика доставки"), "логистика доставки logistics delivery");
  assert.equal(expandUiUxQuery("доставка медицинских товаров"), "доставка медицинских товаров healthcare logistics delivery");
  assert.equal(expandUiUxQuery("доставка еды"), "доставка еды food restaurant");
  assert.equal(expandUiUxQuery("форма подтверждения доставки"), "форма подтверждения доставки form logistics delivery");
  assert.equal(expandUiUxQuery("платформа"), "платформа");
});

test("delivery handoffs retrieve product evidence without UI vocabulary overpowering the task", () => {
  for (const query of [
    "Small operational delivery confirmation form for dispatch coordinators; clear single-task flow, calm visual hierarchy, accessible state feedback.",
    "Assign an owner to a shipment in a responsive form for dispatchers.",
    "Форма подтверждения передачи груза курьеру, ошибки и фокус клавиатуры",
    "Подтвердить ответственного за задержанную доставку, на телефоне и компьютере",
    "Подтверждение получения посылки",
    "Форма dispatch для confirmation of delivery handoff"
  ]) {
    const product = normalizeUiUxKnowledgeInput({ query, domain: "product" });
    const design = normalizeUiUxDesignInput({ query });
    assert.equal(product.query, query);
    assert.equal(design.query, query);
    assert.match(product.search_query, /logistics delivery/);
    assert.doesNotMatch(product.search_query, /form|feedback/);
    assert.match(design.search_query, /logistics delivery/);
    assert.deepEqual(buildUiUxDesignJsonArgs({ query }).normalized, buildUiUxDesignMarkdownArgs({ query }).normalized);
  }
});

test("delivery query focus respects other products, landing pages and explicit technical filters", () => {
  for (const query of [
    "Food delivery confirmation form for a restaurant",
    "Newsletter signup for parcel delivery updates",
    "Confirm email delivery with a form",
    "Confirm continuous delivery for a software release",
    "Landing page for a delivery confirmation service",
    "Survey form builder for delivery feedback",
    "Подтверждение доставки еды",
    "Форма подтверждения доставки электронного письма",
    "Форма подтверждения загрузки файла",
    "Доставка медицинских товаров",
    "Delivery tracking and dispatch management dashboard"
  ]) {
    assert.equal(normalizeUiUxDesignInput({ query }).search_query, expandUiUxQuery(query));
  }
  const query = "Accessible delivery confirmation form with keyboard focus";
  for (const filter of [{ domain: "ux" }, { domain: "web" }, { stack: "react" }]) {
    assert.equal(normalizeUiUxKnowledgeInput({ query, ...filter }).search_query, query);
  }
});
