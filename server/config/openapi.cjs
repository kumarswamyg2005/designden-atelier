"use strict";
const path = require("path");
const swaggerJSDoc = require("swagger-jsdoc");
const swaggerUi = require("swagger-ui-express");

const ROOT = path.join(__dirname, "../..");

module.exports = (app) => {
  const apiServerUrl = process.env.API_BASE_URL || `http://localhost:${parseInt(process.env.PORT, 10) || 5174}`;

  const swaggerOptions = {
    definition: {
      openapi: "3.0.3",
      info: {
        title: "DesignDen API",
        version: "2.0.0",
        description: `
# DesignDen REST API - Complete Documentation

DesignDen is a custom clothing design platform with role-based access control (RBAC).

## Authentication
All authenticated endpoints use **session-based authentication** with cookies.
1. Call \`POST /api/auth/login\` with email/password
2. The server sets a \`connect.sid\` session cookie
3. Include this cookie in subsequent requests
4. For state-changing operations (POST/PUT/DELETE), include CSRF token in \`x-csrf-token\` header

## User Roles
| Role | Description | Access Level |
|------|-------------|--------------|
| **customer** | End users who shop and create custom designs | Cart, Orders, Wishlist, Design Studio |
| **designer** | Professional designers who fulfill custom orders | Design orders, Portfolio, Earnings |
| **manager** | Staff who manage production workflow | Assign orders, Track production, Manage inventory |
| **admin** | System administrators | Full access to all resources |
| **delivery** | Delivery personnel | Pickup and deliver orders |

## 2FA Support
Two-factor authentication via email is supported. When enabled:
1. Login returns \`requires2FA: true\`
2. User receives verification code via email
3. Resend with \`POST /api/auth/2fa/send-login-code\`
4. Complete login by including \`twoFactorCode\` in login request
      `,
      },
      servers: [
        {
          url: apiServerUrl,
          description: "Active API server",
        },
      ],
      tags: [
        { name: "Auth", description: "Authentication and session management" },
        { name: "2FA", description: "Two-factor authentication" },
        { name: "Security", description: "CSRF tokens and security utilities" },
        { name: "Shop", description: "Public product catalog" },
        { name: "Cart", description: "Shopping cart operations (Customer)" },
        { name: "Checkout", description: "Order placement (Customer)" },
        { name: "Customer Orders", description: "Order management for customers" },
        { name: "Design Studio", description: "Custom design creation (Customer)" },
        { name: "Wishlist", description: "Product wishlist (Customer)" },
        { name: "Addresses", description: "Shipping addresses (Customer)" },
        { name: "Reviews", description: "Product reviews" },
        { name: "Designer Dashboard", description: "Designer order management" },
        { name: "Designer Portfolio", description: "Designer profile and portfolio" },
        { name: "Designer Earnings", description: "Designer payouts and earnings" },
        { name: "Manager Dashboard", description: "Production management" },
        { name: "Manager - Designers", description: "Designer assignment and management" },
        { name: "Manager - Delivery", description: "Delivery assignment" },
        { name: "Manager - Products", description: "Product inventory management" },
        { name: "Admin Dashboard", description: "System administration" },
        { name: "Admin - Users", description: "User management" },
        { name: "Admin - Payouts", description: "Payout processing" },
        { name: "Delivery Dashboard", description: "Delivery person operations" },
        { name: "Order Tracking", description: "Order status and tracking" },
        { name: "Messaging", description: "Order-related communication" },
        { name: "Production", description: "Production milestones" },
        { name: "Marketplace", description: "Public designer marketplace" },
        { name: "Feedback", description: "Customer feedback" },
      ],
      components: {
        securitySchemes: {
          cookieAuth: {
            type: "apiKey",
            in: "cookie",
            name: "connect.sid",
          },
          csrfHeader: {
            type: "apiKey",
            in: "header",
            name: "x-csrf-token",
          },
        },
        schemas: {
          // ===== USER & AUTH SCHEMAS =====
          UserSession: {
            type: "object",
            properties: {
              id: { type: "string", description: "User MongoDB ObjectId" },
              username: { type: "string" },
              name: { type: "string" },
              email: { type: "string", format: "email" },
              role: {
                type: "string",
                enum: ["customer", "designer", "manager", "admin", "delivery"],
                description: "User role determining access permissions",
              },
              contactNumber: { type: "string" },
              approved: {
                type: "boolean",
                description: "Whether account is approved (designers/managers require approval)",
              },
              twoFactorEnabled: { type: "boolean" },
            },
          },
          LoginRequest: {
            type: "object",
            required: ["email", "password"],
            properties: {
              email: { type: "string", format: "email", example: "customer@example.com" },
              password: { type: "string", example: "password123" },
              twoFactorCode: {
                type: "string",
                description: "6-digit 2FA code (required if 2FA enabled)",
                example: "123456",
              },
            },
          },
          SignupRequest: {
            type: "object",
            required: ["username", "email", "password"],
            properties: {
              username: { type: "string", example: "johndoe" },
              name: { type: "string", example: "John Doe" },
              email: { type: "string", format: "email", example: "john@example.com" },
              password: { type: "string", minLength: 6, example: "password123" },
              contactNumber: { type: "string", example: "+91 9876543210" },
              role: {
                type: "string",
                enum: ["customer", "designer", "manager", "delivery"],
                default: "customer",
                description: "Designer/Manager roles require admin approval",
              },
            },
          },

          // ===== PRODUCT SCHEMAS =====
          Product: {
            type: "object",
            properties: {
              _id: { type: "string" },
              name: { type: "string", example: "Cotton T-Shirt" },
              description: { type: "string" },
              category: { type: "string", example: "T-Shirt" },
              gender: { type: "string", enum: ["Men", "Women", "Unisex"] },
              price: { type: "number", example: 599 },
              sizes: { type: "array", items: { type: "string" }, example: ["S", "M", "L", "XL"] },
              colors: { type: "array", items: { type: "string" }, example: ["White", "Black", "Blue"] },
              images: { type: "array", items: { type: "string" } },
              inStock: { type: "boolean" },
              stockQuantity: { type: "integer" },
              featured: { type: "boolean" },
              customizable: { type: "boolean" },
            },
          },
          ProductCreateRequest: {
            type: "object",
            required: ["name", "price", "category"],
            properties: {
              name: { type: "string" },
              description: { type: "string" },
              category: { type: "string" },
              gender: { type: "string" },
              price: { type: "number" },
              sizes: { type: "array", items: { type: "string" } },
              colors: { type: "array", items: { type: "string" } },
              images: { type: "array", items: { type: "string" } },
              inStock: { type: "boolean", default: true },
              stockQuantity: { type: "integer", default: 0 },
            },
          },

          // ===== CART SCHEMAS =====
          CartItem: {
            type: "object",
            properties: {
              _id: { type: "string" },
              productId: { type: "string", description: "Product ObjectId for shop items" },
              designId: { type: "string", description: "Design ObjectId for custom items" },
              quantity: { type: "integer", minimum: 1 },
              size: { type: "string" },
              color: { type: "string" },
              addedAt: { type: "string", format: "date-time" },
            },
          },
          CartResponse: {
            type: "object",
            properties: {
              success: { type: "boolean" },
              cart: {
                type: "object",
                properties: {
                  _id: { type: "string" },
                  userId: { type: "string" },
                  items: { type: "array", items: { $ref: "#/components/schemas/CartItem" } },
                  updatedAt: { type: "string", format: "date-time" },
                },
              },
            },
          },
          AddToCartRequest: {
            type: "object",
            required: ["quantity"],
            properties: {
              productId: { type: "string", description: "Product ObjectId (for shop items)" },
              designId: { type: "string", description: "Design ObjectId (for custom items)" },
              quantity: { type: "integer", minimum: 1, example: 1 },
              size: { type: "string", example: "M" },
              color: { type: "string", example: "Blue" },
            },
          },

          // ===== ADDRESS SCHEMAS =====
          ShippingAddress: {
            type: "object",
            required: ["name", "phone", "street", "city", "state", "zipCode"],
            properties: {
              name: { type: "string", example: "John Doe" },
              email: { type: "string", format: "email" },
              phone: { type: "string", example: "+91 9876543210" },
              alternativePhone: { type: "string" },
              street: { type: "string", example: "123 Main Street" },
              landmark: { type: "string" },
              city: { type: "string", example: "Mumbai" },
              state: { type: "string", example: "Maharashtra" },
              zipCode: { type: "string", example: "400001" },
              country: { type: "string", default: "India" },
              addressType: { type: "string", enum: ["home", "work", "other"], default: "home" },
            },
          },
          SavedAddress: {
            type: "object",
            properties: {
              _id: { type: "string" },
              street: { type: "string" },
              city: { type: "string" },
              state: { type: "string" },
              pincode: { type: "string" },
              isDefault: { type: "boolean" },
              createdAt: { type: "string", format: "date-time" },
            },
          },

          // ===== ORDER SCHEMAS =====
          OrderStatus: {
            type: "string",
            enum: [
              "pending",
              "assigned_to_manager",
              "confirmed",
              "processing",
              "assigned_to_designer",
              "designer_accepted",
              "design_in_progress",
              "design_pending_customer_approval",
              "design_approved_by_customer",
              "design_rejected_by_customer",
              "design_ready",
              "design_approved",
              "design_rejected",
              "in_production",
              "production_milestone",
              "production_completed",
              "ready_for_pickup",
              "picked_up",
              "in_transit",
              "out_for_delivery",
              "delivered",
              "cancelled",
              "return_requested",
              "returned",
            ],
            description: "Order workflow status",
          },
          OrderSummary: {
            type: "object",
            properties: {
              _id: { type: "string" },
              orderNumber: { type: "string", example: "DD-20260302-0001" },
              status: { $ref: "#/components/schemas/OrderStatus" },
              orderType: { type: "string", enum: ["shop", "custom"] },
              totalAmount: { type: "number" },
              paymentMethod: { type: "string", enum: ["card", "upi", "netbanking", "cod", "wallet"] },
              paymentStatus: { type: "string", enum: ["pending", "completed", "failed", "refunded"] },
              createdAt: { type: "string", format: "date-time" },
            },
          },
          OrderDetail: {
            type: "object",
            properties: {
              _id: { type: "string" },
              orderNumber: { type: "string" },
              userId: { $ref: "#/components/schemas/UserSession" },
              items: { type: "array", items: { $ref: "#/components/schemas/OrderItem" } },
              totalAmount: { type: "number" },
              status: { $ref: "#/components/schemas/OrderStatus" },
              orderType: { type: "string", enum: ["shop", "custom"] },
              designerId: { type: "string", description: "Assigned designer (custom orders)" },
              deliveryPersonId: { type: "string", description: "Assigned delivery person" },
              shippingAddress: { $ref: "#/components/schemas/ShippingAddress" },
              paymentMethod: { type: "string" },
              paymentStatus: { type: "string" },
              progressPercentage: { type: "integer", minimum: 0, maximum: 100 },
              designProgress: { type: "integer", minimum: 0, maximum: 100 },
              timeline: { type: "array", items: { $ref: "#/components/schemas/TimelineEvent" } },
              designFiles: { type: "array", items: { $ref: "#/components/schemas/DesignFile" } },
              deliveryOTP: { type: "object", properties: { code: { type: "string" } } },
              estimatedDelivery: {
                type: "object",
                properties: { from: { type: "string", format: "date" }, to: { type: "string", format: "date" } },
              },
              createdAt: { type: "string", format: "date-time" },
            },
          },
          OrderItem: {
            type: "object",
            properties: {
              productId: { type: "string" },
              designId: { type: "string" },
              quantity: { type: "integer" },
              size: { type: "string" },
              color: { type: "string" },
              price: { type: "number" },
            },
          },
          TimelineEvent: {
            type: "object",
            properties: {
              status: { type: "string" },
              message: { type: "string" },
              timestamp: { type: "string", format: "date-time" },
              actor: { type: "string" },
            },
          },

          // ===== DESIGN SCHEMAS =====
          Design: {
            type: "object",
            properties: {
              _id: { type: "string" },
              name: { type: "string", example: "Custom Dragon T-Shirt" },
              category: { type: "string" },
              gender: { type: "string" },
              fabric: { type: "string" },
              color: { type: "string" },
              pattern: { type: "string" },
              size: { type: "string" },
              graphic: { type: "string" },
              customText: { type: "string" },
              estimatedPrice: { type: "number" },
              previewImage: { type: "string", description: "Base64 encoded preview" },
              userId: { type: "string" },
              createdAt: { type: "string", format: "date-time" },
            },
          },
          DesignCreateRequest: {
            type: "object",
            required: ["name", "category"],
            properties: {
              name: { type: "string" },
              category: { type: "string" },
              gender: { type: "string" },
              fabric: { type: "string" },
              color: { type: "string" },
              pattern: { type: "string" },
              size: { type: "string" },
              graphic: { type: "string" },
              customText: { type: "string" },
              estimatedPrice: { type: "number" },
              previewImage: { type: "string" },
            },
          },
          DesignFile: {
            type: "object",
            properties: {
              url: { type: "string" },
              name: { type: "string" },
              type: { type: "string", enum: ["image", "file"] },
              uploadedAt: { type: "string", format: "date-time" },
            },
          },
          DesignSubmitRequest: {
            type: "object",
            properties: {
              notes: { type: "string", example: "Design completed as per requirements" },
              files: { type: "array", items: { $ref: "#/components/schemas/DesignFile" } },
            },
          },
          DesignProgressRequest: {
            type: "object",
            properties: {
              progress: { type: "integer", minimum: 0, maximum: 100, example: 50 },
              note: { type: "string", example: "Initial concept completed" },
            },
          },

          // ===== DESIGNER SCHEMAS =====
          DesignerProfile: {
            type: "object",
            properties: {
              bio: { type: "string" },
              specializations: { type: "array", items: { type: "string" }, example: ["T-Shirts", "Ethnic Wear"] },
              experience: { type: "integer", description: "Years of experience" },
              rating: { type: "number", minimum: 0, maximum: 5 },
              totalRatings: { type: "integer" },
              completedOrders: { type: "integer" },
              isAvailable: { type: "boolean" },
              availabilityStatus: { type: "string", enum: ["available", "busy", "not_accepting"] },
              designFee: { type: "number" },
              priceRange: { type: "object", properties: { min: { type: "number" }, max: { type: "number" } } },
              turnaroundDays: { type: "integer" },
              badges: { type: "array", items: { type: "string" } },
            },
          },
          Designer: {
            type: "object",
            properties: {
              _id: { type: "string" },
              name: { type: "string" },
              email: { type: "string" },
              approved: { type: "boolean" },
              designerProfile: { $ref: "#/components/schemas/DesignerProfile" },
            },
          },
          DesignerProfileUpdateRequest: {
            type: "object",
            properties: {
              designerProfile: {
                type: "object",
                properties: {
                  bio: { type: "string" },
                  specializations: { type: "array", items: { type: "string" } },
                  designFee: { type: "number" },
                  priceRange: { type: "object", properties: { min: { type: "number" }, max: { type: "number" } } },
                },
              },
            },
          },
          DesignerAvailabilityRequest: {
            type: "object",
            properties: {
              status: { type: "string", enum: ["available", "busy", "not_accepting"] },
              isAvailable: { type: "boolean" },
            },
          },
          PortfolioItem: {
            type: "object",
            properties: {
              _id: { type: "string" },
              title: { type: "string" },
              description: { type: "string" },
              image: { type: "string" },
              category: { type: "string" },
              createdAt: { type: "string", format: "date-time" },
            },
          },

          // ===== EARNINGS & PAYOUT SCHEMAS =====
          EarningsSummary: {
            type: "object",
            properties: {
              totalEarnings: { type: "number" },
              availableForPayout: { type: "number" },
              pendingEarnings: { type: "number" },
              completedPayouts: { type: "number" },
              designerRate: { type: "number", description: "Platform commission percentage" },
            },
          },
          PayoutRequest: {
            type: "object",
            required: ["amount", "upiId"],
            properties: {
              amount: { type: "number", example: 5000 },
              upiId: { type: "string", example: "designer@upi" },
            },
          },
          Payout: {
            type: "object",
            properties: {
              _id: { type: "string" },
              designerId: { type: "string" },
              amount: { type: "number" },
              upiId: { type: "string" },
              status: { type: "string", enum: ["pending", "approved", "completed", "rejected"] },
              processedAt: { type: "string", format: "date-time" },
              createdAt: { type: "string", format: "date-time" },
            },
          },

          // ===== PRODUCTION SCHEMAS =====
          ProductionMilestone: {
            type: "string",
            enum: [
              "design_review",
              "fabric_selection",
              "cutting",
              "stitching",
              "embroidery",
              "finishing",
              "quality_check",
              "packaging",
              "ready_for_pickup",
            ],
          },
          ProductionProgressRequest: {
            type: "object",
            properties: {
              progressPercentage: { type: "integer", minimum: 0, maximum: 100, example: 50 },
              currentMilestone: { $ref: "#/components/schemas/ProductionMilestone" },
              notes: { type: "string" },
            },
          },
          MilestoneRecord: {
            type: "object",
            properties: {
              _id: { type: "string" },
              orderId: { type: "string" },
              milestone: { $ref: "#/components/schemas/ProductionMilestone" },
              status: { type: "string", enum: ["pending", "in_progress", "completed"] },
              notes: { type: "string" },
              images: { type: "array", items: { type: "string" } },
              completedAt: { type: "string", format: "date-time" },
            },
          },

          // ===== DELIVERY SCHEMAS =====
          DeliveryOrder: {
            type: "object",
            properties: {
              _id: { type: "string" },
              orderNumber: { type: "string" },
              status: { type: "string" },
              shippingAddress: { $ref: "#/components/schemas/ShippingAddress" },
              deliveryOTP: { type: "object", properties: { code: { type: "string" } } },
              deliverySlot: {
                type: "object",
                properties: { date: { type: "string", format: "date" }, timeSlot: { type: "string" } },
              },
              customerPhone: { type: "string" },
            },
          },
          DeliveryStatusUpdateRequest: {
            type: "object",
            properties: {
              status: { type: "string", enum: ["picked_up", "in_transit", "out_for_delivery"] },
              notes: { type: "string" },
            },
          },
          DeliveryVerifyOTPRequest: {
            type: "object",
            required: ["otp"],
            properties: {
              otp: { type: "string", example: "1234" },
            },
          },
          DeliveryStatistics: {
            type: "object",
            properties: {
              totalDeliveries: { type: "integer" },
              completedToday: { type: "integer" },
              pending: { type: "integer" },
              inTransit: { type: "integer" },
            },
          },

          // ===== REVIEW SCHEMAS =====
          Review: {
            type: "object",
            properties: {
              _id: { type: "string" },
              userId: { $ref: "#/components/schemas/UserSession" },
              productId: { type: "string" },
              rating: { type: "integer", minimum: 1, maximum: 5 },
              title: { type: "string" },
              comment: { type: "string" },
              verified: { type: "boolean", description: "Whether user purchased the product" },
              helpful: { type: "array", items: { type: "string" }, description: "User IDs who found review helpful" },
              createdAt: { type: "string", format: "date-time" },
            },
          },
          ReviewCreateRequest: {
            type: "object",
            required: ["rating"],
            properties: {
              rating: { type: "integer", minimum: 1, maximum: 5 },
              title: { type: "string" },
              comment: { type: "string" },
            },
          },
          ReviewStats: {
            type: "object",
            properties: {
              average: { type: "number" },
              total: { type: "integer" },
              distribution: { type: "object", additionalProperties: { type: "integer" } },
            },
          },

          // ===== WISHLIST SCHEMAS =====
          WishlistItem: {
            type: "object",
            properties: {
              _id: { type: "string" },
              productId: { $ref: "#/components/schemas/Product" },
              designId: { $ref: "#/components/schemas/Design" },
              addedAt: { type: "string", format: "date-time" },
            },
          },
          WishlistAddRequest: {
            type: "object",
            properties: {
              productId: { type: "string" },
              designId: { type: "string" },
            },
          },

          // ===== MESSAGING SCHEMAS =====
          Message: {
            type: "object",
            properties: {
              _id: { type: "string" },
              orderId: { type: "string" },
              senderId: { type: "string" },
              senderRole: { type: "string", enum: ["customer", "designer", "manager"] },
              receiverId: { type: "string" },
              receiverRole: { type: "string", enum: ["customer", "designer", "manager"] },
              message: { type: "string" },
              attachments: { type: "array", items: { $ref: "#/components/schemas/DesignFile" } },
              read: { type: "boolean" },
              createdAt: { type: "string", format: "date-time" },
            },
          },
          SendMessageRequest: {
            type: "object",
            required: ["receiverId", "message"],
            properties: {
              receiverId: { type: "string" },
              receiverRole: { type: "string", enum: ["customer", "designer", "manager"] },
              message: { type: "string" },
              attachments: { type: "array", items: { $ref: "#/components/schemas/DesignFile" } },
            },
          },

          // ===== FEEDBACK SCHEMAS =====
          Feedback: {
            type: "object",
            properties: {
              _id: { type: "string" },
              userId: { $ref: "#/components/schemas/UserSession" },
              orderId: { type: "string" },
              rating: { type: "integer", minimum: 1, maximum: 5 },
              comment: { type: "string" },
              createdAt: { type: "string", format: "date-time" },
            },
          },
          FeedbackSubmitRequest: {
            type: "object",
            required: ["rating", "comment"],
            properties: {
              rating: { type: "integer", minimum: 1, maximum: 5 },
              comment: { type: "string" },
              orderId: { type: "string" },
            },
          },

          // ===== TRACKING SCHEMAS =====
          TrackingInfo: {
            type: "object",
            properties: {
              orderId: { type: "string" },
              orderNumber: { type: "string" },
              currentStatus: { $ref: "#/components/schemas/OrderStatus" },
              statusLabel: { type: "string" },
              progressPercentage: { type: "integer" },
              timeline: { type: "array", items: { $ref: "#/components/schemas/TimelineEvent" } },
              estimatedDelivery: {
                type: "object",
                properties: { from: { type: "string", format: "date" }, to: { type: "string", format: "date" } },
              },
              deliveryPartner: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  trackingNumber: { type: "string" },
                  trackingUrl: { type: "string" },
                },
              },
            },
          },

          // ===== ADMIN SCHEMAS =====
          UserStats: {
            type: "object",
            properties: {
              totalUsers: { type: "integer" },
              customers: { type: "integer" },
              designers: { type: "integer" },
              managers: { type: "integer" },
              deliveryPersons: { type: "integer" },
              pendingApprovals: { type: "integer" },
            },
          },
          DashboardStats: {
            type: "object",
            properties: {
              totalOrders: { type: "integer" },
              totalRevenue: { type: "number" },
              pendingOrders: { type: "integer" },
              completedOrders: { type: "integer" },
              activeDesigners: { type: "integer" },
              recentOrders: { type: "array", items: { $ref: "#/components/schemas/OrderSummary" } },
            },
          },

          // ===== CHECKOUT SCHEMAS =====
          CheckoutRequest: {
            type: "object",
            required: ["paymentMethod", "shippingAddress"],
            properties: {
              paymentMethod: { type: "string", enum: ["card", "upi", "netbanking", "cod", "wallet"] },
              shippingAddress: { $ref: "#/components/schemas/ShippingAddress" },
              notes: { type: "string" },
              items: {
                type: "array",
                items: { $ref: "#/components/schemas/CartItem" },
                description: "Optional - if not provided, uses cart items",
              },
            },
          },

          // ===== COMMON RESPONSE SCHEMAS =====
          SuccessMessageResponse: {
            type: "object",
            properties: {
              success: { type: "boolean", example: true },
              message: { type: "string" },
            },
          },
          ErrorResponse: {
            type: "object",
            properties: {
              success: { type: "boolean", example: false },
              message: { type: "string" },
              error: {
                type: "object",
                properties: {
                  code: { type: "string" },
                  details: { type: "string" },
                },
              },
            },
          },
          AuthSuccessResponse: {
            type: "object",
            properties: {
              success: { type: "boolean", example: true },
              message: { type: "string" },
              user: { $ref: "#/components/schemas/UserSession" },
            },
          },
          TwoFactorRequiredResponse: {
            type: "object",
            properties: {
              success: { type: "boolean", example: false },
              requires2FA: { type: "boolean", example: true },
              message: { type: "string", example: "2FA code sent to your email" },
            },
          },
          PaginatedResponse: {
            type: "object",
            properties: {
              success: { type: "boolean" },
              total: { type: "integer" },
              page: { type: "integer" },
              limit: { type: "integer" },
              totalPages: { type: "integer" },
            },
          },
        },
      },
    },
    apis: [path.join(ROOT, "docs/swagger/openapi.annotations.cjs")],
  };

  const openapiSpec = swaggerJSDoc(swaggerOptions);
  const swaggerEnabled = process.env.SWAGGER_ENABLED !== "false";

  if (swaggerEnabled) {
    // Dynamic OpenAPI spec that uses the actual request host
    app.get("/openapi.json", (req, res) => {
      const protocol = req.protocol;
      const host = req.get("host");
      const dynamicSpec = {
        ...openapiSpec,
        servers: [{ url: `${protocol}://${host}`, description: "Current server" }],
      };
      res.setHeader("Content-Type", "application/json");
      res.send(dynamicSpec);
    });

    // Swagger UI with dynamic spec URL
    app.use(
      "/api-docs",
      swaggerUi.serve,
      swaggerUi.setup(null, {
        explorer: true,
        customSiteTitle: "DesignDen API Docs",
        swaggerOptions: {
          url: "/openapi.json",
          withCredentials: true, // ✅ Enable sending cookies with requests
          persistAuthorization: true, // ✅ Remember authorization between page refreshes
        },
      }),
    );

    console.log("✅ Swagger docs enabled at /api-docs (OpenAPI JSON: /openapi.json)");
  }
};
