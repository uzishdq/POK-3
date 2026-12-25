"use client";
import React from "react";
import {
  ColumnDef,
  ColumnFiltersState,
  SortingState,
  VisibilityState,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui/card";
import { Input } from "../ui/input";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";
import { Button } from "../ui/button";
import { Settings2 } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui/table";
import MonthYearFilter from "./month-year-filter";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select";

interface SelectFilterOption {
  label: string;
  value: string;
}

export interface TableSelectFilter {
  columnId: string;
  allLabel: string;
  placeholder?: string;
  className?: string;
  options: SelectFilterOption[];
}

interface TableDateWrapperProps<T> {
  header: string;
  description: string;
  searchBy: string;
  labelSearch: string;
  filterDate: string;
  selectFilters?: TableSelectFilter[];
  initialColumnVisibility?: VisibilityState;
  children?: React.ReactNode;
  data: T[];
  columns: ColumnDef<T>[];
}

export default function TableDateWrapper<T>({
  header,
  description,
  searchBy,
  labelSearch,
  filterDate,
  selectFilters,
  initialColumnVisibility,
  children,
  data,
  columns,
}: Readonly<TableDateWrapperProps<T>>) {
  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>(
    [],
  );
  const [columnVisibility, setColumnVisibility] =
    React.useState<VisibilityState>(initialColumnVisibility ?? {});
  const [rowSelection, setRowSelection] = React.useState({});
  const [pagination, setPagination] = React.useState({
    pageIndex: 0,
    pageSize: 10,
  });

  const table = useReactTable({
    data,
    columns,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    onPaginationChange: setPagination,
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      rowSelection,
      pagination,
    },
  });
  return (
    <Card className="min-w-0 xl:col-span-2" x-chunk="dashboard-01-chunk-4">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid gap-1.5 min-w-0">
          <CardTitle className="text-xl sm:text-2xl">{header}</CardTitle>
          <CardDescription className="text-balance text-sm sm:text-base">
            {description}.
          </CardDescription>
        </div>
        {children}
      </CardHeader>
      <CardContent>
        <div className="w-full min-w-0">
          <div className="flex flex-col gap-2 py-4 md:flex-row md:items-center md:justify-between">
            <Input
              placeholder={`Cari berdasarkan ${labelSearch}`}
              value={
                (table.getColumn(searchBy)?.getFilterValue() as string) ?? ""
              }
              onChange={(event) =>
                table.getColumn(searchBy)?.setFilterValue(event.target.value)
              }
              className="w-full md:max-w-sm"
            />

            <div className="flex w-full flex-wrap items-center justify-between gap-2 md:w-auto md:justify-end">
              {selectFilters?.map((filter) => (
                <Select
                  key={filter.columnId}
                  value={
                    (table
                      .getColumn(filter.columnId)
                      ?.getFilterValue() as string) ?? "ALL"
                  }
                  onValueChange={(value) => {
                    table
                      .getColumn(filter.columnId)
                      ?.setFilterValue(value === "ALL" ? undefined : value);
                    table.setPageIndex(0);
                  }}
                >
                  <SelectTrigger
                    className={filter.className ?? "w-full sm:w-[190px]"}
                  >
                    <SelectValue
                      placeholder={filter.placeholder ?? filter.allLabel}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ALL">{filter.allLabel}</SelectItem>
                    {filter.options.map((opt) => (
                      <SelectItem key={opt.value} value={opt.value}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ))}
              <MonthYearFilter table={table} filterDate={filterDate} />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="ml-auto shrink-0">
                    <Settings2 className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {table
                    .getAllColumns()
                    .filter((column) => column.getCanHide())
                    .map((column) => {
                      return (
                        <DropdownMenuCheckboxItem
                          key={column.id}
                          className="capitalize"
                          checked={column.getIsVisible()}
                          onCheckedChange={(value) =>
                            column.toggleVisibility(!!value)
                          }
                        >
                          {column.columnDef.header?.toString()}
                        </DropdownMenuCheckboxItem>
                      );
                    })}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
          <div className="rounded-md border">
            <Table>
              <TableHeader className="bg-muted">
                {table.getHeaderGroups().map((headerGroup) => (
                  <TableRow key={headerGroup.id}>
                    {headerGroup.headers.map((header) => {
                      return (
                        <TableHead key={header.id}>
                          {header.isPlaceholder
                            ? null
                            : flexRender(
                                header.column.columnDef.header,
                                header.getContext(),
                              )}
                        </TableHead>
                      );
                    })}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {table.getRowModel().rows?.length ? (
                  table.getRowModel().rows.map((row) => (
                    <TableRow
                      key={row.id}
                      data-state={row.getIsSelected() && "selected"}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell key={cell.id}>
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell
                      colSpan={columns.length}
                      className="h-24 text-center"
                    >
                      Tidak Ada Hasil
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
          <div className="flex flex-col gap-4 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center justify-between gap-2 w-full lg:w-auto lg:gap-6">
              <div className="text-sm text-muted-foreground">
                Page {pagination.pageIndex + 1} of{" "}
                {table.getPageCount().toLocaleString()}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground whitespace-nowrap">
                  Data / Page:
                </span>
                <Select
                  value={`${table.getState().pagination.pageSize}`}
                  onValueChange={(value) => {
                    table.setPageSize(Number(value));
                  }}
                >
                  <SelectTrigger className="h-8 w-fit">
                    <SelectValue
                      placeholder={table.getState().pagination.pageSize}
                    />
                  </SelectTrigger>
                  <SelectContent side="top">
                    {[5, 10, 20, 30, 50, 100].map((pageSize) => (
                      <SelectItem key={pageSize} value={`${pageSize}`}>
                        {pageSize}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2"
                onClick={() => table.setPageIndex(0)}
                disabled={!table.getCanPreviousPage()}
              >
                {"<<"}
              </Button>
              <div className="flex flex-wrap items-center justify-center gap-1">
                {Array.from({ length: table.getPageCount() }, (_, i) => i).map(
                  (pageIndex) => {
                    const pageNumber = pageIndex + 1;
                    const currentPage = pagination.pageIndex + 1;

                    // Show first page, last page, current page, and pages around current
                    const showPage =
                      pageNumber === 1 ||
                      pageNumber === table.getPageCount() ||
                      (pageNumber >= currentPage - 1 &&
                        pageNumber <= currentPage + 1);

                    // Show ellipsis
                    if (!showPage) {
                      if (
                        pageNumber === currentPage - 2 ||
                        pageNumber === currentPage + 2
                      ) {
                        return (
                          <Button
                            key={pageIndex}
                            variant="outline"
                            size="sm"
                            disabled
                            className="h-8 min-w-8 px-2"
                          >
                            ...
                          </Button>
                        );
                      }
                      return null;
                    }

                    return (
                      <Button
                        key={pageIndex}
                        variant={
                          pageIndex === pagination.pageIndex
                            ? "default"
                            : "outline"
                        }
                        size="sm"
                        onClick={() => table.setPageIndex(pageIndex)}
                        className="h-8 min-w-8 px-2"
                      >
                        {pageNumber}
                      </Button>
                    );
                  },
                )}
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2"
                onClick={() => table.setPageIndex(table.getPageCount() - 1)}
                disabled={!table.getCanNextPage()}
              >
                {">>"}
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
