import { describe, expect, it } from "vitest";
import {
  amountMatches,
  isProcessed,
  isoWeekKey,
  matchTransaction,
  normalizeText,
  parseFrenchAmount,
  parseFrenchDate,
  rowsToTransactions,
  txnFingerprint,
  weeklyBuckets,
  type ReconCandidate,
} from "./reconciliation";

describe("french number / date parsing", () => {
  it("parses French amounts with space thousands + comma decimals", () => {
    expect(parseFrenchAmount("4 900,00")).toBe(4900);
    expect(parseFrenchAmount("11 200,00")).toBe(11200);
    expect(parseFrenchAmount("159,86")).toBe(159.86);
    expect(parseFrenchAmount(" 1 234,56")).toBe(1234.56); // non-breaking spaces
    expect(parseFrenchAmount("")).toBeNull();
    expect(parseFrenchAmount(null)).toBeNull();
  });
  it("parses DD/MM/YYYY to ISO", () => {
    expect(parseFrenchDate("26/02/2026")).toBe("2026-02-26");
    expect(parseFrenchDate("7/3/2026")).toBe("2026-03-07");
    expect(parseFrenchDate("2026-02-26")).toBe("2026-02-26");
    expect(parseFrenchDate("")).toBe("");
    expect(parseFrenchDate("Date")).toBe("");
  });
});

describe("iso week key", () => {
  it("buckets dates into ISO weeks", () => {
    expect(isoWeekKey("2026-02-26")).toBe("2026-W09");
    // 2026-01-01 is a Thursday → ISO week 1.
    expect(isoWeekKey("2026-01-01")).toBe("2026-W01");
    expect(isoWeekKey("")).toBe("");
  });
});

describe("rowsToTransactions", () => {
  it("skips the header and parses data rows, fingerprinting each", () => {
    const rows = [
      ["Date", "Code Journal", "Libellé", "Débit", "Crédit", "Commentaire"],
      ["26/02/2026", "BQ", "CHRISTIAAN BORN DJURHUUS  19", "4 900,00", "", ""],
      ["02/03/2026", "BQ", "AWS EMEA  CARTE ***6218", "159,86", "", "receipt lost"],
    ];
    const txns = rowsToTransactions(rows);
    expect(txns).toHaveLength(2);
    expect(txns[0]).toMatchObject({ date: "2026-02-26", debit: 4900, credit: 0, codeJournal: "BQ" });
    expect(txns[1].commentaire).toBe("receipt lost"); // preserved
    expect(txns[0].fingerprint).toContain("2026-02-26|4900.00");
  });

  it("fingerprint ignores card mask, case and the Crédit column so re-uploads are stable", () => {
    const a = txnFingerprint("2026-03-02", 159.86, "AWS EMEA  CARTE ***6218");
    const b = txnFingerprint("2026-03-02", 159.86, "aws emea carte ***6218");
    expect(a).toBe(b);
    // Same transaction, lot number later added to the Crédit column → same id.
    const rowsNoLot = rowsToTransactions([["18/04/2026", "BQ", "OSTERIA DODICI 23322", "155,43", "", ""]]);
    const rowsWithLot = rowsToTransactions([["18/04/2026", "BQ", "OSTERIA DODICI 23322", "155,43", "118", ""]]);
    expect(rowsNoLot[0].fingerprint).toBe(rowsWithLot[0].fingerprint);
  });
});

describe("amountMatches (EUR tolerance)", () => {
  it("accepts within the larger of €2 or 1.5%", () => {
    expect(amountMatches(5000, 5000)).toBe(true);
    expect(amountMatches(5000, 4950)).toBe(true); // within 1.5%
    expect(amountMatches(100, 101.5)).toBe(true); // within €2
    expect(amountMatches(5000, 4000)).toBe(false);
    expect(amountMatches(100, null)).toBe(false);
  });
});

describe("matchTransaction", () => {
  const txn = {
    date: "2026-06-03",
    codeJournal: "BQ",
    libelle: "BORN DJURHUUS CONSULTING APS  INVOICE 21 ECS-2026-04",
    debit: 5000,
    credit: 0,
    commentaire: "",
    fingerprint: "fp",
  };
  const cand = (over: Partial<ReconCandidate>): ReconCandidate => ({
    kind: "member", id: "x", label: "", reference: "", amountEur: null, dateIso: null, pdfUrl: null, pdfFilename: null, ...over,
  });

  it("finds each reference on its own in the libellé (invoice number, project code)", () => {
    const t = { ...txn, libelle: "LEADING EDGE I T LTD AGX-2026-15 4431", debit: 30600 };
    const r = matchTransaction(t, [
      cand({ id: "pay", kind: "payment", label: "Jai Parmar", aliases: ["Leading Edge IT Limited"], reference: "4431 AGX-2026-15", refs: ["4431"], projectRef: "AGX-2026-15", amountEur: 30600, dateIso: "2026-06-01" }),
      cand({ id: "near", label: "Someone Else", reference: "INV-9", amountEur: 30500, dateIso: "2026-06-01" }),
    ]);
    expect(r.status).toBe("found");
    expect(r.best?.id).toBe("pay");
    expect(r.best?.refMatch).toBe(true);
  });

  it("picks the invoice whose own number is quoted over a sibling on the same project", () => {
    const t = { ...txn, date: "2026-11-26", libelle: "PAUL RANKIN IT AGX-2026-07 RE-00083", debit: 9365.63 };
    const sib = { label: "Matej Srubar", aliases: ["Paul Rankin IT"], projectRef: "AGX-2026-07" };
    const r = matchTransaction(t, [
      cand({ ...sib, id: "p746", kind: "payment", refs: ["RE-00083"], amountEur: 9365.63, dateIso: "2026-11-26" }),
      cand({ ...sib, id: "p427", kind: "payment", refs: ["RE-00069"], amountEur: 9365.63, dateIso: "2026-11-20" }),
    ]);
    expect(r.status).toBe("found");
    expect(r.best?.id).toBe("p746");
  });

  it("singles out the payment among other invoices of a similar amount", () => {
    const t = { ...txn, date: "2026-12-05", libelle: "LEADING EDGE I T LTD AGX-2026-15 4431", debit: 30600 };
    const r = matchTransaction(t, [
      cand({ id: "pay", kind: "payment", label: "Consultant A", aliases: ["LEADING EDGE I T LTD AGX-2026-15", "Leading Edge IT Limited"], refs: ["4431"], projectRef: "AGX-2026-15", amountEur: 30600, dateIso: "2026-12-05" }),
      cand({ id: "m1", label: "Consultant B", refs: ["INV-B-1"], projectRef: "AGX-2026-14", amountEur: 30400, dateIso: "2026-12-04" }),
      cand({ id: "m2", label: "Consultant C", refs: ["INV-C-1"], projectRef: "AGX-2026-13", amountEur: 31000, dateIso: "2026-10-28" }),
      cand({ id: "m3", label: "Consultant D", refs: ["INV-D-1"], projectRef: "AGX-2026-04", amountEur: 30937.5, dateIso: "2026-10-05" }),
      cand({ id: "m4", label: "Consultant E", refs: ["INV-E-1"], projectRef: "PFB-2026-05", amountEur: 31050, dateIso: "2026-11-29" }),
    ]);
    expect(r.status).toBe("found");
    expect(r.best?.id).toBe("pay");
  });

  it("matches a reference the bank glued together, but not short numeric ones", () => {
    const t = { ...txn, libelle: "PAUL RANKIN IT RE00083 123", debit: 9365.63 };
    const hit = matchTransaction(t, [cand({ id: "a", label: "Matej Srubar", refs: ["RE-00083"], amountEur: 9365.63, dateIso: "2026-06-01" })]);
    expect(hit.best?.refMatch).toBe(true);
    const miss = matchTransaction(t, [cand({ id: "b", label: "Matej Srubar", refs: ["123"], amountEur: 9365.63, dateIso: "2026-06-01" })]);
    expect(miss.best?.refMatch).toBe(false);
  });

  it("auto-accepts a single confident match (amount + name/ref)", () => {
    const r = matchTransaction(txn, [
      cand({ id: "inv1", label: "Born Djurhuus Consulting", reference: "ECS-2026-04", amountEur: 5000, dateIso: "2026-05-28" }),
      cand({ id: "other", label: "Klarity", reference: "FT 2026/4", amountEur: 16800, dateIso: "2026-06-01" }),
    ]);
    expect(r.status).toBe("found");
    expect(r.best?.id).toBe("inv1");
  });

  it("flags review when two invoices share the amount but names are weak", () => {
    const r = matchTransaction({ ...txn, libelle: "VIREMENT 5000" }, [
      cand({ id: "a", label: "Alpha", reference: "A-1", amountEur: 5000, dateIso: "2026-05-20" }),
      cand({ id: "b", label: "Beta", reference: "B-2", amountEur: 5000, dateIso: "2026-05-22" }),
    ]);
    expect(r.status).toBe("review");
    expect(r.candidates.length).toBe(2);
  });

  it("matches a member by their company alias when the libellé shows the company", () => {
    const companyTxn = {
      date: "2026-11-05", codeJournal: "BQ", libelle: "LITTLE CUBE CONSULTING GMBH",
      debit: 38593.75, credit: 0, commentaire: "", fingerprint: "fp2",
    };
    const r = matchTransaction(companyTxn, [
      cand({ id: "jen", label: "Jennifer Example", aliases: ["Little Cube Consulting GmbH"], reference: "INV-9", amountEur: 38593.75, dateIso: "2026-11-01" }),
    ]);
    expect(r.status).toBe("found");
    expect(r.best?.id).toBe("jen");
  });

  it("returns not_found when no candidate matches the amount", () => {
    const r = matchTransaction(txn, [cand({ id: "a", label: "Born Djurhuus", reference: "ECS-2026-04", amountEur: 999 })]);
    expect(r.status).toBe("not_found");
    expect(r.best).toBeNull();
  });
});

describe("isProcessed / weeklyBuckets", () => {
  it("processed when sent or annotated", () => {
    expect(isProcessed({ sentToFulllAt: "2026-11-01T10:00:00Z" })).toBe(true);
    expect(isProcessed({ resolution: "receipt_lost" })).toBe(true);
    expect(isProcessed({ sentToFulllAt: "", resolution: "" })).toBe(false);
    expect(isProcessed({})).toBe(false);
  });

  it("headline 'missing' counts not-found AND not-processed, by transaction week", () => {
    const rows = [
      { date: "2026-02-26", matchStatus: "not_found" as const }, // W09 missing
      { date: "2026-02-24", matchStatus: "not_found" as const, resolution: "personal" }, // W09 processed
      { date: "2026-02-25", matchStatus: "review" as const }, // W09 review
      { date: "2026-03-07", matchStatus: "found" as const }, // W10 found (not processed)
    ];
    const buckets = weeklyBuckets(rows);
    const w09 = buckets.find((b) => b.week === "2026-W09")!;
    expect(w09.missing).toBe(1);
    expect(w09.review).toBe(1);
    expect(w09.processed).toBe(1);
    expect(w09.total).toBe(3);
    const w10 = buckets.find((b) => b.week === "2026-W10")!;
    expect(w10.found).toBe(1);
    expect(w10.missing).toBe(0);
  });
});

describe("normalizeText", () => {
  it("strips accents, card masks and punctuation", () => {
    expect(normalizeText("Libellé")).toBe("LIBELLE");
    expect(normalizeText("AWS EMEA  CARTE ***6218")).toBe("AWS EMEA");
  });
});
