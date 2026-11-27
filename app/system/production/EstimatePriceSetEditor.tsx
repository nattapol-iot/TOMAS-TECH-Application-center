"use client";
import { useId, useState } from "react";
import { apiRequest, type BootstrapData, type EstimateCostItem, type EstimateCostWorkspace } from "../api-client";
import { currentLocale, useT } from "../i18n";
import { Field, Modal } from "../ui";
import { LocalizedText } from "../LocalizedText";
import { estimateUxCopy } from "../../../lib/estimate-ux";
import { pickedId, pickerValueOf, supplierPickerOptions } from "../../../lib/estimate-picker-options";
import { SearchSelect } from "./SearchSelect";
const copy = (th: string, en: string, ja: string) => estimateUxCopy(currentLocale(), th, en, ja);
/* Supplier and Quotation reference are required (QA 2026-11-27): each says under itself what is missing while it is
   empty, and Save set stays disabled until both are filled, as before. The supplier is found by name, code or ERP code. */
export function EstimatePriceSetEditor({
  workspace,
  bootstrap,
  members,
  header,
  onClose,
  onSaved,
}: {
  workspace: EstimateCostWorkspace;
  bootstrap: BootstrapData;
  members: EstimateCostItem[];
  header?: EstimateCostItem;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const t = useT();
  const supplierNoteId = useId(),
    referenceNoteId = useId();
  const [componentRows, setComponentRows] = useState(members.map((line) => ({ id: line.id, quantityPerSet: line.quantityPerSet ?? line.quantity, unit: line.unit })));
  const [newItems, setNewItems] = useState<{ itemCode: string; description: string; quantityPerSet: number; unit: string }[]>([]);
  const [name, setName] = useState(header?.description ?? "Equipment Set A");
  const [quantity, setQuantity] = useState(header?.quantity ?? 1);
  const [price, setPrice] = useState(header?.unitCost ?? members.reduce((sum, line) => sum + line.lineTotal, 0));
  const [supplier, setSupplier] = useState(header?.supplierId ?? members[0]?.supplierId ?? 0);
  const [reference, setReference] = useState(header?.referenceNumber ?? members[0]?.referenceNumber ?? "");
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const supplierMissing = !(supplier > 0),
    referenceMissing = !reference.trim();
  const valid =
    members.length > 0 &&
    name.trim() &&
    !referenceMissing &&
    !supplierMissing &&
    Number.isInteger(quantity) &&
    quantity > 0 &&
    quantity <= 1000000 &&
    [...componentRows, ...newItems].every((row) => Number.isInteger(row.quantityPerSet) && row.quantityPerSet > 0 && row.quantityPerSet * quantity <= 1000000000 && row.unit.trim()) &&
    newItems.every((row) => row.itemCode.trim() && row.description.trim()) &&
    price > 0 &&
    price <= 1000000000;
  const save = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setError("");
    try {
      await apiRequest(`/api/v1/estimates/${workspace.header.id}/price-sets`, {
        method: "POST",
        body: JSON.stringify({
          estimateRowVersion: workspace.header.rowVersion,
          setKey: header?.priceSetKey,
          lineIds: members.map((line) => line.id),
          components: componentRows,
          newItems,
          name,
          quantity,
          unitCost: price,
          supplierId: supplier,
          referenceNumber: reference,
        }),
      });
      await onSaved();
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      size="xl"
      title={header ? "แก้ไขราคาเซ็ต / Edit Set Price" : "รวมเป็นเซ็ต / Set Price"}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn default" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="btn primary" disabled={busy || !valid} onClick={() => void save()}>
            Save set
          </button>
        </>
      }
    >
      {error ? (
        <div role="alert" className="info-strip red">
          {error}
        </div>
      ) : null}
      <div className="info-strip">ราคาเซ็ตแทนที่ราคารายชิ้นที่เลือก ไม่นับซ้ำ • จำนวนอุปกรณ์ด้านล่างเป็นจำนวนต่อ 1 เซ็ต</div>
      <div className="form-grid two est-price-set-form">
        <Field label="ชื่อเซ็ต / Set name">
          <input maxLength={500} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Supplier *">
          <SearchSelect
            value={pickerValueOf(supplier)}
            options={supplierPickerOptions(bootstrap.suppliers, supplier, (id) => `${copy("ผู้ขาย #", "Supplier #", "仕入先 #")}${id} ${copy("(ไม่ใช้งานแล้ว)", "(inactive)", "(無効)")}`)}
            onChange={(value) => setSupplier(pickedId(value) ?? 0)}
            required
            invalid={supplierMissing}
            describedBy={supplierMissing ? supplierNoteId : undefined}
            label={t("Supplier")}
            placeholder={copy("พิมพ์ชื่อหรือรหัสผู้ขายเพื่อค้นหา", "Type a supplier name or code", "仕入先の名称またはコードを入力")}
            noMatchText={copy("ไม่พบผู้ขายนี้ในทะเบียน เพิ่มได้ที่ Master Data", "No such supplier in the register; add it under Master Data.", "登録にない仕入先です。マスタデータで追加してください。")}
            clearLabel={t("CRM.clearChoice")}
            showLabel={copy("แสดงรายชื่อผู้ขาย", "Show supplier list", "仕入先リストを表示")}
            moreText={t("CRM.listCut")}
          />
          {supplierMissing ? (
            <small id={supplierNoteId} className="field-error">
              {copy("ต้องเลือกผู้ขายที่เสนอราคาเซ็ตนี้", "Choose the supplier who quoted this set.", "このセットを見積もった仕入先を選択してください。")}
            </small>
          ) : null}
        </Field>
        <Field label="ราคา / Set (THB)">
          <input type="number" min="0.0001" step="0.0001" value={price} onChange={(e) => setPrice(Number(e.target.value))} />
        </Field>
        <Field label="จำนวนเซ็ต / Sets">
          <input type="number" min="1" step="1" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} />
        </Field>
        <Field label="Quotation reference *">
          <input
            required
            aria-invalid={referenceMissing || undefined}
            aria-describedby={referenceMissing ? referenceNoteId : undefined}
            maxLength={200}
            value={reference}
            onChange={(e) => setReference(e.target.value)}
          />
          {referenceMissing ? (
            <small id={referenceNoteId} className="field-error">
              {copy("ใส่เลขที่ใบเสนอราคาของผู้ขาย", "Enter the supplier's quotation number.", "仕入先の見積番号を入力してください。")}
            </small>
          ) : null}
        </Field>
        <Field label="รวมราคาเซ็ต / Total">
          <input readOnly value={(quantity * price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} />
        </Field>
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Description</th>
              <th>Qty / Set</th>
              <th>Total Qty</th>
              <th>Unit</th>
              <th>Price</th>
            </tr>
          </thead>
          <tbody>
            {members.map((line, index) => (
              <tr key={line.id}>
                <td>{line.itemCode}</td>
                <td>{line.description}</td>
                <td>
                  <input
                    aria-label={"Qty per set " + line.itemCode}
                    type="number"
                    min="1"
                    step="1"
                    disabled={busy}
                    value={componentRows[index].quantityPerSet}
                    onChange={(event) => setComponentRows((rows) => rows.map((row, i) => (i === index ? { ...row, quantityPerSet: Number(event.target.value) } : row)))}
                  />
                </td>
                <td>{componentRows[index].quantityPerSet * quantity}</td>
                <td>
                  <input
                    aria-label={"Unit " + line.itemCode}
                    maxLength={50}
                    disabled={busy}
                    value={componentRows[index].unit}
                    onChange={(event) => setComponentRows((rows) => rows.map((row, i) => (i === index ? { ...row, unit: event.target.value } : row)))}
                  />
                </td>
                <td>
                  <LocalizedText text={"Included in the set price"} />
                </td>
              </tr>
            ))}
            {newItems.map((row, index) => (
              <tr key={index}>
                <td>
                  <input
                    aria-label={"New item code " + index}
                    placeholder="Item code"
                    maxLength={100}
                    disabled={busy}
                    value={row.itemCode}
                    onChange={(event) => setNewItems((rows) => rows.map((r, i) => (i === index ? { ...r, itemCode: event.target.value } : r)))}
                  />
                </td>
                <td>
                  <input
                    aria-label={"New description " + index}
                    placeholder="Description"
                    maxLength={500}
                    disabled={busy}
                    value={row.description}
                    onChange={(event) => setNewItems((rows) => rows.map((r, i) => (i === index ? { ...r, description: event.target.value } : r)))}
                  />
                </td>
                <td>
                  <input
                    aria-label={"New qty per set " + index}
                    type="number"
                    min="1"
                    step="1"
                    disabled={busy}
                    value={row.quantityPerSet}
                    onChange={(event) => setNewItems((rows) => rows.map((r, i) => (i === index ? { ...r, quantityPerSet: Number(event.target.value) } : r)))}
                  />
                </td>
                <td>{row.quantityPerSet * quantity}</td>
                <td>
                  <input
                    aria-label={"New unit " + index}
                    maxLength={50}
                    disabled={busy}
                    value={row.unit}
                    onChange={(event) => setNewItems((rows) => rows.map((r, i) => (i === index ? { ...r, unit: event.target.value } : r)))}
                  />
                </td>
                <td>
                  <button type="button" className="btn ghost sm" disabled={busy} onClick={() => setNewItems((rows) => rows.filter((_, i) => i !== index))}>
                    ลบแถว
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        type="button"
        className="btn default"
        disabled={busy || newItems.length + members.length >= 500}
        onClick={() => setNewItems((rows) => [...rows, { itemCode: "", description: "", quantityPerSet: 1, unit: "Pcs" }])}
      >
        + เพิ่ม Item ในเซ็ต
      </button>
      <p className="muted">รายการใหม่รวมอยู่ในราคาเซ็ตเดิม หากผู้ขายเปลี่ยนราคา ให้แก้ราคา / Set ด้านบนด้วย</p>
    </Modal>
  );
}
