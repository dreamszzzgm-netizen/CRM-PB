import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight, Check, Loader2 } from 'lucide-react';
import { PearlButton } from '@/components/ui/pearl-button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { cn } from '@/lib/utils';

export interface MultistepFormStep {
  id: string;
  title: string;
  description?: string;
}

export interface MultistepFormProps {
  steps: MultistepFormStep[];
  currentStep: number;
  onStepChange: (stepIndex: number) => void;
  onNext: () => void;
  onPrev: () => void;
  onSubmit: () => void;
  isStepValid?: boolean;
  isSubmitting?: boolean;
  allowJumpToAnyStep?: boolean;
  submitLabel?: string;
  submittingLabel?: string;
  nextLabel?: string;
  backLabel?: string;
  readOnly?: boolean;
  extraFooterActions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

export const multistepFadeInUp = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.24 } },
};

const contentVariants = {
  hidden: { opacity: 0, x: 24 },
  visible: { opacity: 1, x: 0, transition: { duration: 0.24 } },
  exit: { opacity: 0, x: -24, transition: { duration: 0.16 } },
};

export const MultistepForm: React.FC<MultistepFormProps> = ({
  steps,
  currentStep,
  onStepChange,
  onNext,
  onPrev,
  onSubmit,
  isStepValid = true,
  isSubmitting = false,
  allowJumpToAnyStep = false,
  submitLabel = 'Сохранить',
  submittingLabel = 'Сохранение...',
  nextLabel = 'Далее',
  backLabel = 'Назад',
  readOnly = false,
  extraFooterActions,
  children,
  className,
}) => {
  const safeStep = Math.max(0, Math.min(currentStep, steps.length - 1));
  const activeStep = steps[safeStep];
  const isLastStep = safeStep === steps.length - 1;
  const progressWidth =
    steps.length > 1 ? (safeStep / (steps.length - 1)) * 100 : 100;

  return (
    <div className={cn('w-full mx-auto', className)}>
      {/* Progress indicator */}
      <motion.div
        className="mb-5"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <div className="flex justify-between gap-2 mb-2">
          {steps.map((step, index) => {
            const canClick = allowJumpToAnyStep || index <= safeStep;
            const isCompleted = index < safeStep;
            const isCurrent = index === safeStep;

            return (
              <motion.button
                key={step.id}
                type="button"
                disabled={!canClick}
                onClick={() => {
                  if (canClick) onStepChange(index);
                }}
                className={cn(
                  'flex flex-1 flex-col items-center text-center group focus:outline-none',
                  canClick ? 'cursor-pointer' : 'cursor-default'
                )}
                whileHover={canClick ? { scale: 1.04 } : undefined}
                whileTap={canClick ? { scale: 0.96 } : undefined}
              >
                <div
                  className={cn(
                    'w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-semibold transition-all duration-200 border',
                    isCompleted
                      ? 'bg-primary text-primary-foreground border-primary'
                      : isCurrent
                      ? 'bg-primary text-primary-foreground border-primary ring-4 ring-primary/20'
                      : 'bg-muted text-muted-foreground border-border'
                  )}
                >
                  {isCompleted ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <span>{index + 1}</span>
                  )}
                </div>
                <span
                  className={cn(
                    'text-[11px] mt-1.5 hidden sm:block leading-tight transition-colors',
                    isCurrent
                      ? 'text-primary font-semibold'
                      : isCompleted
                      ? 'text-foreground font-medium'
                      : 'text-muted-foreground'
                  )}
                >
                  {step.title}
                </span>
              </motion.button>
            );
          })}
        </div>

        <div className="w-full bg-muted h-1.5 rounded-full overflow-hidden mt-2">
          <motion.div
            className="h-full bg-primary"
            initial={false}
            animate={{ width: `${progressWidth}%` }}
            transition={{ duration: 0.25 }}
          />
        </div>
      </motion.div>

      {/* Form card */}
      <Card className="border border-[#DFE6ED] dark:border-slate-800 shadow-sm rounded-2xl overflow-hidden bg-white dark:bg-slate-900 text-card-foreground">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeStep?.id ?? safeStep}
            initial="hidden"
            animate="visible"
            exit="exit"
            variants={contentVariants}
          >
            {activeStep && (
              <CardHeader className="pb-4 pt-5 px-5 sm:px-6 border-b border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/75 dark:bg-slate-800/40">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-base sm:text-lg font-semibold tracking-tight text-[#15324B] dark:text-slate-100">
                      {activeStep.title}
                    </CardTitle>
                    {activeStep.description && (
                      <CardDescription className="text-xs sm:text-[13px] mt-1 text-[#345064] dark:text-slate-400">
                        {activeStep.description}
                      </CardDescription>
                    )}
                  </div>
                  <span className="text-xs font-medium text-[#345064] dark:text-slate-400 tabular-nums shrink-0">
                    Шаг {safeStep + 1} из {steps.length}
                  </span>
                </div>
              </CardHeader>
            )}

            <CardContent className="p-5 sm:p-6 space-y-4">
              {children}
            </CardContent>
          </motion.div>
        </AnimatePresence>

        <CardFooter className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-4 border-t border-[#DFE6ED] dark:border-slate-800 bg-[#F5F7FA]/65 dark:bg-slate-900/70">
          <div className="flex items-center gap-2">
            <PearlButton
              type="button"
              variant="secondary"
              size="md"
              onClick={onPrev}
              disabled={safeStep === 0 || isSubmitting}
              icon={<ChevronLeft className="h-4 w-4" />}
            >
              {backLabel}
            </PearlButton>
            {extraFooterActions}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {!isLastStep && (
              <PearlButton
                type="button"
                variant="primary"
                size="md"
                onClick={onNext}
                disabled={!isStepValid || isSubmitting}
                trailingIcon={<ChevronRight className="h-4 w-4" />}
              >
                {nextLabel}
              </PearlButton>
            )}

            {(isLastStep || (allowJumpToAnyStep && !readOnly)) && !readOnly && (
              <PearlButton
                type="button"
                variant={isLastStep ? 'primary' : 'secondary'}
                size="md"
                onClick={onSubmit}
                disabled={!isStepValid || isSubmitting}
                icon={
                  isSubmitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Check className="h-4 w-4" />
                  )
                }
              >
                {isSubmitting ? submittingLabel : submitLabel}
              </PearlButton>
            )}
          </div>
        </CardFooter>
      </Card>
    </div>
  );
};
