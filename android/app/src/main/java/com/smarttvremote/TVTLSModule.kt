package com.smarttvremote

import android.util.Base64
import android.util.Log
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.Arguments
import java.io.ByteArrayInputStream
import java.io.InputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.security.KeyFactory
import java.security.KeyStore
import java.security.PrivateKey
import java.security.SecureRandom
import java.security.cert.CertificateFactory
import java.security.cert.X509Certificate
import java.security.interfaces.RSAPrivateKey
import java.security.interfaces.RSAPublicKey
import java.security.spec.PKCS8EncodedKeySpec
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import javax.net.ssl.KeyManager
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSocket
import javax.net.ssl.X509ExtendedKeyManager
import javax.net.ssl.X509TrustManager

class TVTLSModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  companion object {
    private const val TAG = "SmartTVRemote-TLS"
  }

  private val executor: ExecutorService = Executors.newCachedThreadPool()
  @Volatile private var socket: SSLSocket? = null
  @Volatile private var connectedPort: Int = 0

  override fun getName(): String = "TVTLS"

  private fun sendEvent(name: String, params: com.facebook.react.bridge.WritableMap) {
    reactContext
      .getJSModule(com.facebook.react.modules.core.DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
      .emit(name, params)
  }

  private fun stripPem(pem: String, type: String): ByteArray {
    val begin = "-----BEGIN $type-----"
    val end = "-----END $type-----"
    val cleaned = pem
      .replace(begin, "")
      .replace(end, "")
      .replace(Regex("\\s"), "")
    return Base64.decode(cleaned, Base64.DEFAULT)
  }

  private fun parseCertificate(pem: String): X509Certificate =
    CertificateFactory.getInstance("X.509")
      .generateCertificate(ByteArrayInputStream(pem.toByteArray(Charsets.US_ASCII)))
      as X509Certificate

  private fun parsePrivateKey(pem: String): PrivateKey {
    val keyFactory = KeyFactory.getInstance("RSA")
    if (pem.contains("BEGIN PRIVATE KEY")) {
      val keyBytes = stripPem(pem, "PRIVATE KEY")
      return keyFactory.generatePrivate(PKCS8EncodedKeySpec(keyBytes))
    }
    if (pem.contains("BEGIN RSA PRIVATE KEY")) {
      val pkcs1Bytes = stripPem(pem, "RSA PRIVATE KEY")
      val asn1 = org.bouncycastle.asn1.pkcs.RSAPrivateKey.getInstance(
        org.bouncycastle.asn1.ASN1Primitive.fromByteArray(pkcs1Bytes)
      )
      val spec = java.security.spec.RSAPrivateKeySpec(
        asn1.modulus,
        asn1.privateExponent
      )
      return keyFactory.generatePrivate(spec)
    }
    throw IllegalArgumentException("Unsupported private key PEM format")
  }

  private class IdentityKeyManager(
    private val privateKey: PrivateKey,
    private val certificate: X509Certificate
  ) : X509ExtendedKeyManager() {
    private val alias = "smarttvremote"

    override fun getClientAliases(
      keyType: String?,
      issuers: Array<java.security.Principal>?
    ): Array<String>? {
      Log.i(
        TAG,
        "KeyManager.getClientAliases keyType=$keyType issuers=${issuers?.map { it.name }}"
      )
      return arrayOf(alias)
    }

    override fun chooseClientAlias(
      keyTypes: Array<String>?,
      issuers: Array<java.security.Principal>?,
      socket: Socket?
    ): String? {
      Log.i(
        TAG,
        "KeyManager.chooseClientAlias keyTypes=${keyTypes?.toList()} " +
          "issuers=${issuers?.map { it.name }} returningAlias=$alias"
      )
      return alias
    }

    override fun getServerAliases(
      keyType: String?,
      issuers: Array<java.security.Principal>?
    ): Array<String>? = null

    override fun chooseServerAlias(
      keyType: String?,
      issuers: Array<java.security.Principal>?,
      socket: Socket?
    ): String? = null

    override fun getCertificateChain(forAlias: String?): Array<X509Certificate>? {
      Log.i(
        TAG,
        "KeyManager.getCertificateChain alias=$forAlias " +
          "subject=${certificate.subjectX500Principal} " +
          "issuer=${certificate.issuerX500Principal} " +
          "serial=${certificate.serialNumber}"
      )
      return arrayOf(certificate)
    }

    override fun getPrivateKey(forAlias: String?): PrivateKey? {
      Log.i(
        TAG,
        "KeyManager.getPrivateKey alias=$forAlias " +
          "algorithm=${privateKey.algorithm} format=${privateKey.format}"
      )
      return privateKey
    }
  }

  private class BlindTrustManager : X509TrustManager {
    override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
    override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) {}
    override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {}
  }

  private class PinnedTrustManager(
    private val pinnedCertificate: X509Certificate
  ) : X509TrustManager {
    override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
    override fun checkClientTrusted(chain: Array<X509Certificate>, authType: String) {}
    override fun checkServerTrusted(chain: Array<X509Certificate>, authType: String) {
      if (chain.isEmpty()) {
        throw java.security.cert.CertificateException("TV certificate chain is empty")
      }
      if (!chain[0].encoded.contentEquals(pinnedCertificate.encoded)) {
        throw java.security.cert.CertificateException(
          "TV server certificate does not match the pinned certificate"
        )
      }
    }
  }

  private fun detailException(error: Exception): String {
    val parts = mutableListOf<String>()
    var current: Throwable? = error
    while (current != null) {
      parts += "${current.javaClass.name}: ${current.message ?: "<no message>"}"
      current = current.cause
    }
    parts += Log.getStackTraceString(error)
    return parts.joinToString("\n")
  }

  private fun toPem(cert: X509Certificate): String {
    val encoded = Base64.encodeToString(cert.encoded, Base64.NO_WRAP)
    val lines = encoded.chunked(64).joinToString("\n")
    return "-----BEGIN CERTIFICATE-----\n$lines\n-----END CERTIFICATE-----\n"
  }

  private fun sha256Fingerprint(cert: X509Certificate): String {
    val digest = java.security.MessageDigest.getInstance("SHA-256")
    return digest.digest(cert.encoded)
      .joinToString(":") { "%02X".format(it) }
  }

  @ReactMethod
  fun connect(
    host: String,
    port: Int,
    certificatePem: String,
    privateKeyPem: String,
    pinnedCertificatePem: String?,
    promise: Promise
  ) {
    executor.execute {
      try {
        closeInternal()
        val clientCertificate = parseCertificate(certificatePem)
        val privateKey = parsePrivateKey(privateKeyPem)

        val certPublicKey = clientCertificate.publicKey
        val rsaCertificateMatchesPrivateKey =
          certPublicKey is RSAPublicKey && privateKey is RSAPrivateKey &&
            certPublicKey.modulus == privateKey.modulus

        var selfSignatureValid = false
        var selfSignatureError: String? = null
        try {
          clientCertificate.verify(clientCertificate.publicKey)
          selfSignatureValid = true
        } catch (error: Exception) {
          selfSignatureError = "${error.javaClass.name}: ${error.message}"
        }

        val keyUsage = clientCertificate.keyUsage?.mapIndexed { index, value ->
          "$index=$value"
        } ?: "none"
        val extendedKeyUsage = try {
          clientCertificate.extendedKeyUsage ?: "none"
        } catch (_: Exception) {
          "unavailable"
        }

        Log.i(
          TAG,
          "Client identity diagnostics: " +
            "certificateMatchesPrivateKey=$rsaCertificateMatchesPrivateKey, " +
            "certVersion=${clientCertificate.version}, " +
            "basicConstraints=${clientCertificate.basicConstraints}, " +
            "keyUsage=$keyUsage, " +
            "extendedKeyUsage=$extendedKeyUsage, " +
            "subject=${clientCertificate.subjectX500Principal}, " +
            "issuer=${clientCertificate.issuerX500Principal}, " +
            "serial=${clientCertificate.serialNumber}, " +
            "sigAlg=${clientCertificate.sigAlgName}, " +
            "selfSignatureValid=$selfSignatureValid, " +
            "selfSignatureError=${selfSignatureError ?: "none"}"
        )

        if (!rsaCertificateMatchesPrivateKey) {
          throw IllegalArgumentException(
            "Client certificate public key does not match the private key"
          )
        }
        if (!selfSignatureValid) {
          throw IllegalArgumentException(
            "Client certificate self-signature is invalid: ${selfSignatureError ?: "unknown"}"
          )
        }

        val keyManager = IdentityKeyManager(privateKey, clientCertificate)
        val trustManager =
          if (!pinnedCertificatePem.isNullOrBlank()) {
            PinnedTrustManager(parseCertificate(pinnedCertificatePem))
          } else {
            BlindTrustManager()
          }

        val sslContext = SSLContext.getInstance("TLS")
        sslContext.init(
          arrayOf<KeyManager>(keyManager),
          arrayOf(trustManager),
          SecureRandom()
        )

        Log.i(
          TAG,
          "Client certificate before handshake: " +
            "subject=${clientCertificate.subjectX500Principal}, " +
            "issuer=${clientCertificate.issuerX500Principal}, " +
            "serial=${clientCertificate.serialNumber}, " +
            "notBefore=${clientCertificate.notBefore}, " +
            "notAfter=${clientCertificate.notAfter}, " +
            "signatureAlgorithm=${clientCertificate.sigAlgName}, " +
            "publicKey=${clientCertificate.publicKey.algorithm}, " +
            "protocol=TLSv1.2"
        )

        val sslSocket =
          sslContext.socketFactory.createSocket(host, port) as SSLSocket
        sslSocket.useClientMode = true
        sslSocket.enabledProtocols = arrayOf("TLSv1.2")
        sslSocket.startHandshake()

        socket = sslSocket
        connectedPort = port
        val peerCertificate =
          sslSocket.session.peerCertificates.firstOrNull() as? X509Certificate
            ?: throw java.security.cert.CertificateException(
              "TV TLS peer certificate was not available"
            )

        val result = Arguments.createMap()
        result.putString("certificatePem", toPem(peerCertificate))
        result.putString(
          "fingerprint256",
          sha256Fingerprint(peerCertificate)
        )
        val rsa = peerCertificate.publicKey as java.security.interfaces.RSAPublicKey
        result.putString("modulus", rsa.modulus.toString(16).uppercase())
        result.putString("exponent", rsa.publicExponent.toString(16).uppercase())
        result.putString("protocol", sslSocket.session.protocol)
        result.putString("cipherSuite", sslSocket.session.cipherSuite)
        promise.resolve(result)

        startReceiver(sslSocket, port)
      } catch (error: Exception) {
        val details = detailException(error)
        Log.e(TAG, "TLS connect failed:\n$details", error)
        val map = Arguments.createMap()
        map.putInt("port", port)
        map.putString("message", "TLS handshake failed (TLSv1.2): $details")
        sendEvent("TVTLSError", map)
        promise.reject("TVTLS_HANDSHAKE_FAILED", details, error)
      }
    }
  }

  private fun startReceiver(sslSocket: SSLSocket, port: Int) {
    executor.execute {
      val buffer = ByteArray(4096)
      try {
        val input = sslSocket.inputStream
        while (!sslSocket.isClosed) {
          val read = input.read(buffer)
          if (read < 0) break
          val hex = buffer.copyOf(read)
            .joinToString("") { "%02X".format(it) }
          val map = Arguments.createMap()
          map.putInt("port", port)
          map.putString("dataHex", hex)
          sendEvent("TVTLSData", map)
        }
      } catch (error: Exception) {
        if (!sslSocket.isClosed) {
          val details = detailException(error)
          Log.e(TAG, "TLS receiver failed:\n$details", error)
          val map = Arguments.createMap()
          map.putInt("port", port)
          map.putString("message", "TLS socket closed: $details")
          sendEvent("TVTLSError", map)
        }
      } finally {
        if (socket === sslSocket) {
          socket = null
          val map = Arguments.createMap()
          map.putInt("port", port)
          sendEvent("TVTLSClosed", map)
        }
      }
    }
  }

  @ReactMethod
  fun writeHex(dataHex: String, port: Int, promise: Promise) {
    executor.execute {
      try {
        val sslSocket = socket
          ?: throw IllegalStateException("TV TLS socket is not connected")
        if (connectedPort != port) {
          throw IllegalStateException("TV TLS socket port mismatch")
        }
        val bytes = dataHex.chunked(2)
          .map { it.toInt(16).toByte() }
          .toByteArray()
        sslSocket.outputStream.write(bytes)
        sslSocket.outputStream.flush()
        promise.resolve(true)
      } catch (error: Exception) {
        val details = detailException(error)
        Log.e(TAG, "TLS write failed:\n$details", error)
        promise.reject("TVTLS_WRITE_FAILED", details, error)
      }
    }
  }

  @ReactMethod
  fun close(promise: Promise) {
    executor.execute {
      closeInternal()
      promise.resolve(true)
    }
  }

  private fun closeInternal() {
    socket?.let { sslSocket ->
      try {
        sslSocket.close()
      } catch (_: Exception) {
      }
    }
    socket = null
  }

  override fun onCatalystInstanceDestroy() {
    closeInternal()
    executor.shutdownNow()
  }
}
