import React, { useState, useEffect, useRef } from "react";
import { FileDropZone, type UploadDropzoneItem } from "@/components/ui/file-drop-zone";
import { FileText } from "lucide-react";

const ALLOWED_DOC_MIMES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

export default function UploadProgressCardDemo() {
  const [uploadItem, setUploadItem] = useState<UploadDropzoneItem | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!isUploading) return;

    timerRef.current = setInterval(() => {
      setUploadItem((prev) => {
        if (!prev) return prev;
        const next = Math.min(100, prev.progress + Math.random() * 14 + 6);
        if (next >= 100) {
          if (timerRef.current) clearInterval(timerRef.current);
          setIsUploading(false);
          return { ...prev, progress: 100, status: "complete" };
        }
        return { ...prev, progress: next, status: "uploading" };
      });
    }, 250);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isUploading]);

  const handleFilesSelected = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (timerRef.current) clearInterval(timerRef.current);
    setUploadItem({
      id: `${file.name}-${Date.now()}`,
      fileName: file.name,
      fileSize: file.size,
      progress: 8,
      status: "uploading",
      icon: <FileText className="h-8 w-8 text-blue-500" />,
    });
    setIsUploading(true);
  };

  const handleCancel = () => {
    if (timerRef.current) clearInterval(timerRef.current);
    setIsUploading(false);
    setUploadItem(null);
  };

  return (
    <div className="flex w-full max-w-lg flex-col items-center space-y-4 p-4">
      <FileDropZone
        upload={uploadItem}
        onFilesSelected={handleFilesSelected}
        onCancelUpload={handleCancel}
        accept=".pdf,.doc,.docx"
        allowedMimeTypes={ALLOWED_DOC_MIMES}
        maxSizeBytes={10 * 1024 * 1024}
        title="Перетащите файл сюда или нажмите для выбора"
        description="PDF, DOC, DOCX • до 10 МБ"
      />
    </div>
  );
}
