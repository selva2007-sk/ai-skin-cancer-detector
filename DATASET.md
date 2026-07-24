# HAM10000 Skin Lesion Dataset Structure

This document outlines the structure of the HAM10000 (Human Against Machine with 10000 training images) dataset used for training the skin lesion classification model.

## Dataset Overview
- **Total Images**: 10,015 dermatoscopic images.
- **Format**: JPG
- **Resolution**: ~600x450 pixels.

## Directory Structure
```
dataset/
├── train/
│    ├── akiec/ (Actinic Keratoses)
│    ├── bcc/   (Basal Cell Carcinoma)
│    ├── bkl/   (Benign Keratosis-like lesions)
│    ├── df/    (Dermatofibroma)
│    ├── mel/   (Melanoma)
│    ├── nv/    (Melanocytic Nevi)
│    └── vasc/  (Vascular lesions)
│
├── test/
│    ├── akiec/
│    ├── bcc/
│    ├── bkl/
│    ├── df/
│    ├── mel/
│    ├── nv/
│    └── vasc/
```

## Metadata (HAM10000_metadata.csv)
The dataset includes a metadata file with the following fields:
- `image_id`: Unique identifier for the image (e.g., ISIC_0024306).
- `lesion_id`: Identifier for the lesion (multiple images may exist for one lesion).
- `dx`: Diagnosis label (akiec, bcc, bkl, df, mel, nv, vasc).
- `dx_type`: How the diagnosis was confirmed (histopathology, follow-up, consensus, confocal).
- `age`: Age of the patient.
- `sex`: Sex of the patient.
- `localization`: Body part where the lesion is located.

## CNN Model Architecture
The classification system utilizes a Convolutional Neural Network (CNN) architecture optimized for dermatoscopic images.

### Preprocessing Pipeline:
1. **Resizing**: Images are resized to 224x224 or 299x299 depending on the backbone.
2. **Normalization**: Pixel values are normalized to [0, 1] or standardized using ImageNet mean/std.
3. **Data Augmentation**: 
   - Random Horizontal/Vertical Flips
   - Random Rotation (up to 90 degrees)
   - Color Jitter (Brightness, Contrast)
   - Random Zoom

### Model Components:
- **Backbone**: EfficientNet-B0 or ResNet-50 (Pre-trained on ImageNet).
- **Global Average Pooling**: Reduces spatial dimensions.
- **Dense Layers**: Fully connected layers with Dropout (0.5) for regularization.
- **Output Layer**: Softmax activation with 7 units (one for each skin disease category).

### Training Parameters:
- **Loss Function**: Categorical Crossentropy.
- **Optimizer**: Adam (Learning rate: 0.0001).
- **Validation Split**: 20% of the training data.
- **Metrics**: Accuracy, F1-Score, Confusion Matrix.
