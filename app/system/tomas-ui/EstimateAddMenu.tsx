"use client";
/*
 * One "Add" entry per tab (UX audit 2026-11-28, P2 "จุดเริ่มที่ซ้ำ"): the Materials tab and the Labor tab each have one
 * primary Add button. Its menu starts with typing an item in, then the other ways the tab supports (price library,
 * supplier quotation, module template, Excel / CSV import, copy from another estimate; for labor: supplier man-hour, a
 * labor package, travel, a new work package). A module's own footer opens the same menu aimed at that module, so the
 * destination is never lost. The menu is the kit's DropdownMenu (keyboard: Enter / Space / arrows / Escape).
 */
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, NamedIcon } from "@tomas-tc/ui";
import { TomasUi } from "./TomasUi";
import { useTri } from "./EstimateKitParts";

export type MaterialAddSource = "manual" | "price" | "quotation" | "template" | "import" | "copy";

function Item({ icon, label, detail, onSelect, guide }: { icon: string; label: string; detail?: string; onSelect: () => void; guide?: string }) {
  return (
    <DropdownMenuItem onSelect={onSelect} className="items-start gap-2 py-2" data-guide={guide}>
      <NamedIcon name={icon} className="mt-0.5 size-4 shrink-0" />
      <span className="grid gap-0.5">
        <span className="text-sm">{label}</span>
        {detail ? <span className="text-muted-foreground text-xs">{detail}</span> : null}
      </span>
    </DropdownMenuItem>
  );
}

/** The Materials tab's Add button; with a module, the footer's "More ways to add" for that module. */
export function EstimateMaterialAddMenu({
  disabled,
  module,
  onPick,
  compact,
}: {
  disabled?: boolean;
  /** The module a footer menu adds to; the toolbar menu has none. */
  module?: string;
  onPick: (source: MaterialAddSource) => void;
  compact?: boolean;
}) {
  const tri = useTri();
  return (
    <TomasUi className="inline-flex">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {compact ? (
            <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" disabled={disabled} data-guide={module ? undefined : "estimate.addItem"}>
              <NamedIcon name="list-plus" className="size-4" />
              {tri("วิธีเพิ่มอื่น", "More ways to add", "その他の追加方法")}
              <NamedIcon name="chevron-down" className="size-3.5" />
            </Button>
          ) : (
            <Button type="button" size="sm" disabled={disabled} data-guide="estimate.addItem">
              <NamedIcon name="plus" className="size-4" />
              {tri("เพิ่มรายการ", "Add item", "明細を追加")}
              <NamedIcon name="chevron-down" className="size-3.5" />
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72 max-w-[calc(100vw-2rem)]">
          {module ? <DropdownMenuLabel className="text-muted-foreground truncate text-xs">{`${tri("เพิ่มเข้าโมดูล", "Adds to module", "追加先モジュール")}: ${module}`}</DropdownMenuLabel> : null}
          <Item
            icon="pencil"
            label={tri("กรอกเอง", "Enter manually", "手入力")}
            detail={tri("พิมพ์รายการและราคาเอง", "Type the item and its price", "明細と価格を入力")}
            onSelect={() => onPick("manual")}
            guide="estimate.addManual"
          />
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-muted-foreground text-xs">{tri("หรือดึงจาก", "Or bring in from", "または次から取り込む")}</DropdownMenuLabel>
          <Item
            icon="search"
            label={tri("คลังราคา", "Price library", "価格ライブラリ")}
            detail={tri("ราคาจาก Estimate และประวัติการซื้อ", "Prices from estimates and purchases", "見積と購買履歴の価格")}
            onSelect={() => onPick("price")}
            guide="estimate.addFromLibrary"
          />
          <Item icon="file-text" label={tri("ใบเสนอราคาผู้ขาย", "Supplier quotation", "仕入先見積")} onSelect={() => onPick("quotation")} />
          <Item icon="layers" label={tri("Template โมดูล", "Module template", "モジュールテンプレート")} onSelect={() => onPick("template")} />
          <Item icon="upload" label={tri("นำเข้า Excel / CSV", "Import Excel or CSV", "Excel・CSVを取り込む")} onSelect={() => onPick("import")} />
          <Item icon="copy" label={tri("คัดลอกจาก Estimate อื่น", "Copy from another estimate", "別の見積からコピー")} onSelect={() => onPick("copy")} />
        </DropdownMenuContent>
      </DropdownMenu>
    </TomasUi>
  );
}

export type LaborAddChoice = "activity" | "supplier" | "package" | "travel" | "workPackage";

/** The Labor tab's Add button for the discipline that is open. */
export function EstimateLaborAddMenu({
  disabled,
  discipline,
  canAddManhour,
  canAddExpense,
  onPick,
}: {
  disabled?: boolean;
  /** The open discipline's name, as the sheet shows it. */
  discipline: string;
  canAddManhour: boolean;
  canAddExpense: boolean;
  onPick: (choice: LaborAddChoice) => void;
}) {
  const tri = useTri();
  return (
    <TomasUi className="inline-flex">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" size="sm" disabled={disabled} data-guide="estimate.laborAdd">
            <NamedIcon name="plus" className="size-4" />
            {`${tri("เพิ่ม", "Add", "追加")} · ${discipline}`}
            <NamedIcon name="chevron-down" className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72 max-w-[calc(100vw-2rem)]">
          <DropdownMenuLabel className="text-muted-foreground text-xs">{`${tri("สาขา", "Discipline", "分野")}: ${discipline}`}</DropdownMenuLabel>
          {canAddManhour ? (
            <>
              <Item
                icon="user-plus"
                label={tri("งานของทีมเรา", "In-house activity", "社内の作業")}
                detail={tri("พิมพ์ในตาราง อัตราจาก Rate Master", "Type it in the sheet; rate from the Rate Master", "表に入力。単価は単価マスターから")}
                onSelect={() => onPick("activity")}
                guide="estimate.laborAddActivity"
              />
              <Item
                icon="building-2"
                label={tri("ค่าแรงผู้ขาย", "Supplier man-hour", "外注工数")}
                detail={tri("ต้องมีผู้ขาย เลขและวันที่ใบเสนอราคา", "Needs the supplier, quotation number and date", "仕入先・見積番号・見積日が必要")}
                onSelect={() => onPick("supplier")}
                guide="estimate.laborAddSupplier"
              />
              <Item icon="package" label={tri("จากชุดค่าแรง", "From a labor package", "工数パッケージから")} onSelect={() => onPick("package")} guide="estimate.laborAddPackage" />
            </>
          ) : null}
          {canAddExpense ? (
            <Item icon="plane" label={tri("ค่าเดินทาง ที่พัก เบี้ยเลี้ยง", "Travel, hotel or per diem", "旅費・宿泊・日当")} onSelect={() => onPick("travel")} guide="estimate.laborAddTravel" />
          ) : null}
          {canAddManhour ? (
            <>
              <DropdownMenuSeparator />
              <Item icon="folder-plus" label={tri("Work package ใหม่", "New work package", "新しいワークパッケージ")} onSelect={() => onPick("workPackage")} />
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    </TomasUi>
  );
}
