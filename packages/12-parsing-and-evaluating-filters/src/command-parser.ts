type FilterNode =
  FieldExpr |
  AndExpr;

type FieldExpr = {
  kind: 'field_expr';
  path: string;
  val: any;
};

type AndExpr = {
  kind: 'and_expr';
  list: FilterNode[];
};

export function compileFilter(filter: Record<string, any>): FilterNode {
  const items: FieldExpr[] = [];
  for (const [key, val] of Object.entries(filter)) {
    items.push({
      kind: 'field_expr',
      path: key,
      val,
    });
  }
  const root: FilterNode = {
    kind: 'and_expr',
    list: items,
  };

  return root;
}

export function evalFilterMatch(doc: Record<string, any>, filterExprIR: FilterNode): boolean {
  switch (filterExprIR.kind) {
    case 'field_expr': {
      return doc[filterExprIR.path] == filterExprIR.val;
    }
    case 'and_expr': {
      for (const expr of filterExprIR.list) {
        const r = evalFilterMatch(doc, expr);
        if (!r) return false;
      }
      return true;
    }
  }
  return false;
}