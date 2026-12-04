import { DatasetInfo } from "@/src/entities/dataset";
import { DatasetRow } from "@/app/components/DatasetRow";
import { DATASET_CARDS } from "@/app/constants/datasets";
import { withCardFacts } from "@/app/utils/datasetCardInfo";

interface DatasetCardWidgetProps {
  dataset: DatasetInfo;
}

export default function DatasetCardWidget({ dataset }: DatasetCardWidgetProps) {
  const cardConfig = DATASET_CARDS.find(
    // TODO: Update this to use a slug or uuid when we have those in the API
    (c) => c.dataset_id === dataset.dataset_id
  );

  return (
    <DatasetRow
      dataset={withCardFacts(dataset, cardConfig)}
      img={cardConfig?.img}
      viewOnly={cardConfig?.viewOnly}
      showKind
    />
  );
}
