import * as React from "react"
import { AnimatePresence, motion } from "framer-motion"
import { AlertCircle, UploadCloud, X } from "lucide-react"

import { cn } from "@/lib/utils"
import {
  UploadProgressCard,
  type UploadProgressCardProps,
} from "@/components/ui/progress-card"

export interface UploadDropzoneItem {
  id?: string
  fileName: string
  fileSize: number
  progress: number
  status?: UploadProgressCardProps["status"]
  icon?: React.ReactNode
}

export interface FileDropZoneProps {
  /** Called with accepted files when dropped onto the zone or selected via file picker. */
  onFilesSelected: (files: File[]) => void
  /** Called when the cancel button on an UploadProgressCard is clicked. */
  onCancelUpload?: (item: UploadDropzoneItem) => void
  /** Optional single active/completed upload rendered inside UploadProgressCard. */
  upload?: UploadDropzoneItem | null
  /** Optional list of uploads rendered as UploadProgressCard items. */
  uploads?: UploadDropzoneItem[]
  /** Comma-separated accepted extensions or MIME types (e.g. ".pdf,.doc,.docx"). */
  accept?: string
  /** Explicit list of allowed MIME types (e.g. ["application/pdf", "image/png"]). */
  allowedMimeTypes?: string[]
  /** Allow dropping or choosing multiple files at once. */
  multiple?: boolean
  /** Disable drag-and-drop and click-to-browse interactions. */
  disabled?: boolean
  /** Max allowed size per file in bytes. */
  maxSizeBytes?: number
  /** Whether to display an inline error alert when validation fails. Defaults to true. */
  showErrorAlert?: boolean
  /** Callback invoked when dropped/selected files fail validation. */
  onReject?: (rejectedFiles: File[], reason: string) => void
  /** Primary heading displayed inside the drop zone. */
  title?: string
  /** Heading shown while dragging files over the drop zone. */
  dragActiveTitle?: string
  /** Helper text displayed below the heading. */
  description?: string
  /** Optional icon displayed in the drop zone prompt. */
  icon?: React.ReactNode
  /** Optional extra controls kept clickable without triggering file browse. */
  headerActions?: React.ReactNode
  className?: string
  dropzoneClassName?: string
  cardClassName?: string
}

export type UploadDropzoneProps = FileDropZoneProps

function formatSizeLimit(bytes: number): string {
  if (bytes < 1024) return `${bytes} Б`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} КБ`
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(/\.0$/, "")} МБ`
}

function matchesMimeList(mimeType: string, allowedList: string[]): boolean {
  const normalizedMime = mimeType.toLowerCase()
  return allowedList.some((entry) => {
    const token = entry.trim().toLowerCase()
    if (!token) return false
    if (token.endsWith("/*")) {
      return normalizedMime.startsWith(token.slice(0, -1))
    }
    return normalizedMime === token
  })
}

function matchesAccept(
  file: File,
  accept?: string,
  allowedMimeTypes?: string[]
): boolean {
  const fileName = file.name.toLowerCase()
  const mimeType = file.type.toLowerCase()

  const acceptTokens = (accept || "")
    .split(",")
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean)

  const matchesAcceptRule =
    acceptTokens.length === 0 ||
    acceptTokens.some((token) => {
      if (token.startsWith(".")) {
        return fileName.endsWith(token)
      }
      if (token.endsWith("/*")) {
        return mimeType.startsWith(token.slice(0, -1))
      }
      return mimeType === token
    })

  if (!matchesAcceptRule) return false

  if (allowedMimeTypes && allowedMimeTypes.length > 0) {
    // Some browsers omit file.type for certain extensions (e.g., .doc/.docx on Windows/Linux);
    // allow when file.type is empty ONLY if `accept` explicitly matched by extension.
    if (!mimeType) {
      return acceptTokens.some((token) => token.startsWith(".") && fileName.endsWith(token))
    }
    return matchesMimeList(mimeType, allowedMimeTypes)
  }

  return true
}

export const FileDropZone = React.forwardRef<HTMLDivElement, FileDropZoneProps>(
  (
    {
      onFilesSelected,
      onCancelUpload,
      upload,
      uploads,
      accept,
      allowedMimeTypes,
      multiple = false,
      disabled = false,
      maxSizeBytes,
      showErrorAlert = true,
      onReject,
      title = "Перетащите файл сюда или нажмите для выбора",
      dragActiveTitle = "Отпустите файл для начала загрузки",
      description,
      icon,
      headerActions,
      className,
      dropzoneClassName,
      cardClassName,
    },
    ref
  ) => {
    const inputRef = React.useRef<HTMLInputElement>(null)
    const dragCounterRef = React.useRef(0)
    const [isDragging, setIsDragging] = React.useState(false)
    const [validationError, setValidationError] = React.useState<string | null>(null)

    const items = React.useMemo<UploadDropzoneItem[]>(() => {
      if (uploads && uploads.length > 0) return uploads
      if (upload) return [upload]
      return []
    }, [upload, uploads])

    const effectiveAccept = React.useMemo(() => {
      if (accept && accept.trim()) return accept
      if (allowedMimeTypes && allowedMimeTypes.length > 0) {
        return allowedMimeTypes.join(",")
      }
      return undefined
    }, [accept, allowedMimeTypes])

    const processFiles = React.useCallback(
      (fileList: FileList | null) => {
        if (disabled || !fileList || fileList.length === 0) return

        const rawFiles = Array.from(fileList)
        const candidates = multiple ? rawFiles : rawFiles.slice(0, 1)

        const accepted: File[] = []
        const rejectedType: File[] = []
        const rejectedSize: File[] = []

        for (const file of candidates) {
          if (!matchesAccept(file, accept, allowedMimeTypes)) {
            rejectedType.push(file)
            continue
          }
          if (typeof maxSizeBytes === "number" && file.size > maxSizeBytes) {
            rejectedSize.push(file)
            continue
          }
          accepted.push(file)
        }

        const errorMessages: string[] = []

        if (rejectedType.length > 0) {
          const allowedHint = accept
            ? accept.replace(/\./g, "").toUpperCase()
            : allowedMimeTypes?.join(", ")
          const msg = `Недопустимый тип файла: ${rejectedType
            .map((f) => f.name)
            .join(", ")}${allowedHint ? ` (разрешены: ${allowedHint})` : ""}`
          errorMessages.push(msg)
          onReject?.(rejectedType, msg)
        }

        if (rejectedSize.length > 0 && typeof maxSizeBytes === "number") {
          const msg = `Превышен допустимый размер (${formatSizeLimit(
            maxSizeBytes
          )}): ${rejectedSize.map((f) => f.name).join(", ")}`
          errorMessages.push(msg)
          onReject?.(rejectedSize, msg)
        }

        if (errorMessages.length > 0) {
          setValidationError(errorMessages.join(" "))
        } else {
          setValidationError(null)
        }

        if (accepted.length > 0) {
          onFilesSelected(accepted)
        }
      },
      [
        accept,
        allowedMimeTypes,
        disabled,
        maxSizeBytes,
        multiple,
        onFilesSelected,
        onReject,
      ]
    )

    const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault()
      e.stopPropagation()
      if (disabled) return
      dragCounterRef.current += 1
      setIsDragging(true)
    }

    const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault()
      e.stopPropagation()
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = disabled ? "none" : "copy"
      }
      if (!disabled && !isDragging) {
        setIsDragging(true)
      }
    }

    const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault()
      e.stopPropagation()
      if (disabled) return
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1)
      if (dragCounterRef.current === 0) {
        setIsDragging(false)
      }
    }

    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault()
      e.stopPropagation()
      dragCounterRef.current = 0
      setIsDragging(false)
      if (disabled) return
      processFiles(e.dataTransfer?.files ?? null)
    }

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      processFiles(e.target.files)
      e.target.value = ""
    }

    const openFileDialog = () => {
      if (disabled) return
      inputRef.current?.click()
    }

    const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (disabled) return
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault()
        openFileDialog()
      }
    }

    return (
      <div ref={ref} className={cn("w-full space-y-3", className)}>
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-disabled={disabled}
          onClick={openFileDialog}
          onKeyDown={handleKeyDown}
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={cn(
            "relative flex flex-col gap-3 rounded-xl border-2 border-dashed p-4 transition-all outline-none",
            "border-[#DFE6ED] dark:border-slate-700 bg-[#F5F7FA]/80 dark:bg-slate-800/30",
            !disabled &&
              "cursor-pointer hover:border-[#0358A1]/60 dark:hover:border-sky-500 hover:bg-[#E8EFF3]/55 dark:hover:bg-blue-950/20 focus-visible:ring-2 focus-visible:ring-[#0358A1]/40",
            isDragging &&
              !disabled &&
              "border-[#0358A1] dark:border-sky-400 bg-[#E8EFF3]/90 dark:bg-blue-950/40 ring-2 ring-[#0358A1]/20 scale-[1.005]",
            validationError &&
              !isDragging &&
              "border-[#BA2138]/60 dark:border-rose-700 bg-rose-50/45 dark:bg-rose-950/15",
            disabled && "opacity-60 cursor-not-allowed",
            dropzoneClassName
          )}
        >
          <input
            ref={inputRef}
            type="file"
            accept={effectiveAccept}
            multiple={multiple}
            disabled={disabled}
            onChange={handleInputChange}
            className="hidden"
            tabIndex={-1}
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div
                className={cn(
                  "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border transition-colors",
                  isDragging
                    ? "border-[#0358A1]/40 bg-[#E8EFF3] text-[#0358A1] dark:border-blue-700 dark:bg-blue-900/50 dark:text-sky-300"
                    : validationError
                      ? "border-rose-200 bg-rose-50/90 text-[#BA2138] dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-400"
                      : "border-[#DFE6ED] bg-white text-[#345064] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                )}
              >
                {icon || <UploadCloud className="h-5 w-5" />}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#15324B] dark:text-slate-100">
                  {isDragging ? dragActiveTitle : title}
                </div>
                {description && (
                  <p className="text-[11px] text-[#345064] dark:text-slate-400 mt-0.5">
                    {description}
                  </p>
                )}
              </div>
            </div>

            {headerActions && (
              <div
                className="flex items-center gap-2 shrink-0"
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                {headerActions}
              </div>
            )}
          </div>
        </div>

        <AnimatePresence>
          {showErrorAlert && validationError && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-800/80 bg-rose-50/90 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-[#BA2138] dark:text-rose-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-[#BA2138] dark:text-rose-400" />
              <div className="flex-1 min-w-0 leading-relaxed font-medium">
                {validationError}
              </div>
              <button
                type="button"
                onClick={() => setValidationError(null)}
                className="p-0.5 rounded-md text-[#BA2138] hover:text-[#96192c] dark:hover:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/50 transition-colors"
                aria-label="Закрыть предупреждение"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence mode="popLayout">
          {items.map((item, index) => (
            <UploadProgressCard
              key={item.id ?? `${item.fileName}-${index}`}
              fileName={item.fileName}
              fileSize={item.fileSize}
              progress={item.progress}
              status={item.status}
              icon={item.icon}
              onCancel={() => onCancelUpload?.(item)}
              className={cn("max-w-none", cardClassName)}
            />
          ))}
        </AnimatePresence>
      </div>
    )
  }
)

FileDropZone.displayName = "FileDropZone"

export const UploadDropzone = FileDropZone
