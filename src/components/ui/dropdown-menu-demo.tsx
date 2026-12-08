import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { Pencil, Trash, Copy } from "lucide-react";

const DropdownMenuDemo = () => {
  return (
    <DropdownMenu
      options={[
        {
          label: "Редактировать",
          onClick: () => console.log("Edit"),
          Icon: <Pencil className="h-3.5 w-3.5 text-[#0358A1] dark:text-sky-400" />,
        },
        {
          label: "Дублировать",
          onClick: () => console.log("Duplicate"),
          Icon: <Copy className="h-3.5 w-3.5 text-[#345064] dark:text-slate-400" />,
        },
        {
          label: "Удалить",
          onClick: () => console.log("Delete"),
          destructive: true,
          Icon: <Trash className="h-3.5 w-3.5" />,
        },
      ]}
    >
      Действия
    </DropdownMenu>
  );
};

export { DropdownMenuDemo };
